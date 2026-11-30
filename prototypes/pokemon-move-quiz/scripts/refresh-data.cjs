'use strict';
// Regenerates the bundled snapshot; never called by the game itself.
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const root = path.resolve(__dirname, '..');
const VERSION = 'scarlet-violet';
const { atomicWrite, buildOfflineData } = require('./build-data.cjs');
const CSV = 'https://raw.githubusercontent.com/PokeAPI/pokeapi/master/data/v2/csv';

function parseCsv(text) {
  const rows = []; let row = []; let value = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (quoted && text[i + 1] === '"') { value += '"'; i++; }
      else quoted = !quoted;
    } else if (char === ',' && !quoted) { row.push(value); value = ''; }
    else if (char === '\n' && !quoted) { row.push(value.replace(/\r$/, '')); rows.push(row); row = []; value = ''; }
    else value += char;
  }
  if (quoted) throw new Error('Unterminated CSV field.');
  if (value || row.length) { row.push(value.replace(/\r$/, '')); rows.push(row); }
  const header = rows.shift();
  return rows.filter(row => row.some(Boolean)).map(row => Object.fromEntries(header.map((key, index) => [key, row[index] ?? ''])));
}

async function mapLimit(items, limit, operation) {
  const results = new Array(items.length); let next = 0;
  await Promise.all(Array.from({ length: Math.min(items.length, limit) }, async () => {
    while (next < items.length) { const index = next++; results[index] = await operation(items[index], index); }
  }));
  return results;
}

async function download(url) {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}: ${url}`), { status: response.status });
      return Buffer.from(await response.arrayBuffer());
    } catch (error) { if (error.status === 404 || attempt === 2) throw error; }
  }
}
function gitBlobSha(contents) {
  return createHash('sha1').update(Buffer.from(`blob ${contents.length}\0`)).update(contents).digest('hex');
}
function buildNameSnapshot(speciesRows, nameRows, sourceFiles, snapshot) {
  const localized = language => Object.fromEntries(nameRows.filter(row => row.local_language_id === language).map(row => [row.pokemon_species_id, row.name]));
  const korean = localized('3'); const english = localized('9');
  const pokemon = speciesRows.map(row => ({ id: Number(row.id), name: korean[row.id], englishName: english[row.id], slug: row.identifier }));
  if (!pokemon.length || pokemon.some(row => !row.name || !row.englishName || !row.slug)) throw new Error('Incomplete national name catalog.');
  return { meta: { source: 'PokeAPI', snapshot, speciesCount: pokemon.length, sourceFiles }, pokemon };
}

function indexById(rows, field) {
  return Object.fromEntries(rows.map(row => [row.id, row[field]]));
}

function buildQuizSnapshot(tables, nationalNames, sourceFiles, snapshot) {
  const version = tables['version_groups.csv'].find(row => row.identifier === VERSION);
  if (!version) throw new Error(`Missing version group: ${VERSION}`);
  const forms = tables['pokemon.csv'];
  const speciesByForm = indexById(forms, 'species_id');
  const defaultForms = new Set(forms.filter(row => row.is_default === '1').map(row => row.id));
  const methods = indexById(tables['pokemon_move_methods.csv'], 'identifier');
  const types = indexById(tables['types.csv'], 'identifier');
  const categories = indexById(tables['move_damage_classes.csv'], 'identifier');
  const moveNames = Object.fromEntries(tables['move_names.csv']
    .filter(row => row.local_language_id === '3').map(row => [row.move_id, row.name]));
  const namesById = new Map(nationalNames.pokemon.map(pokemon => [pokemon.id, pokemon]));
  const typesByForm = new Map();
  for (const row of tables['pokemon_types.csv']) {
    const slots = typesByForm.get(row.pokemon_id) ?? [];
    slots[Number(row.slot) - 1] = types[row.type_id];
    typesByForm.set(row.pokemon_id, slots);
  }

  const firstLearner = new Map();
  const versionLearnsets = new Map();
  for (const row of tables['pokemon_moves.csv']) {
    const speciesId = speciesByForm[row.pokemon_id];
    if (!speciesId) throw new Error(`Unknown learner: ${row.pokemon_id}`);
    const prior = firstLearner.get(row.move_id);
    if (prior === undefined) firstLearner.set(row.move_id, speciesId);
    else if (prior !== speciesId) firstLearner.set(row.move_id, null);

    if (row.version_group_id !== version.id || !defaultForms.has(row.pokemon_id)) continue;
    const method = methods[row.pokemon_move_method_id];
    if (!method) throw new Error(`Unknown move learn method: ${row.pokemon_move_method_id}`);
    const learnset = versionLearnsets.get(row.pokemon_id) ?? new Map();
    const id = Number(row.move_id);
    const move = learnset.get(id) ?? { id, learn: [] };
    move.learn.push({ method, level: Number(row.level), order: row.order === '' ? null : Number(row.order) });
    learnset.set(id, move);
    versionLearnsets.set(row.pokemon_id, learnset);
  }

  const usedMoves = new Set();
  const pokemon = [];
  for (const [formId, learnset] of versionLearnsets) {
    const id = Number(speciesByForm[formId]);
    const names = namesById.get(id);
    const pokemonTypes = typesByForm.get(formId);
    if (!names || !pokemonTypes?.length || pokemonTypes.includes(undefined)) {
      throw new Error(`Incomplete species data: ${id}`);
    }
    const moves = [...learnset.values()].sort((a, b) => a.id - b.id);
    const signatureMoveIds = [];
    for (const move of moves) {
      usedMoves.add(move.id);
      if (firstLearner.get(String(move.id)) === String(id)) signatureMoveIds.push(move.id);
    }
    pokemon.push({ id, name: names.name, englishName: names.englishName, types: pokemonTypes,
      image: `assets/sprites/${formId}.png`, moves, signatureMoveIds });
  }
  pokemon.sort((a, b) => a.id - b.id);
  if (!pokemon.length || new Set(pokemon.map(p => p.id)).size !== pokemon.length) {
    throw new Error(`Empty or duplicate-species roster for ${VERSION}.`);
  }

  const moves = tables['moves.csv'].filter(row => usedMoves.has(Number(row.id))).map(row => ({
    id: Number(row.id), name: moveNames[row.id], slug: row.identifier,
    type: types[row.type_id], pp: Number(row.pp), category: categories[row.damage_class_id],
  }));
  if (moves.length !== usedMoves.size || moves.some(move => !move.name || !move.type || !move.pp || !move.category)) {
    throw new Error('Incomplete move catalog. Existing snapshot retained.');
  }
  return {
    meta: { versionGroup: VERSION, versionLabel: '스칼렛·바이올렛', source: 'PokeAPI', snapshot,
      scannedSpecies: nationalNames.pokemon.length, pokemonCount: pokemon.length, moveCount: moves.length,
      signatureRule: 'PokeAPI 전체 습득 기록에서 폼을 같은 종으로 합쳤을 때 한 종만 배우는 기술.', sourceFiles },
    moves, pokemon,
  };
}

function formatSnapshot(snapshot) {
  const fields = Object.entries(snapshot).map(([key, value]) => {
    const contents = Array.isArray(value)
      ? `[\n${value.map(record => `    ${JSON.stringify(record)}`).join(',\n')}\n  ]`
      : JSON.stringify(value);
    return `  "${key}": ${contents}`;
  });
  return `{\n${fields.join(',\n')}\n}\n`;
}

async function prepareImages(pokemon, refreshAssets) {
  const pngHeader = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const exists = file => fs.access(file).then(() => true, () => false);
  const sprites = 'https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon';
  async function savePng(file, url, fallback) {
    if (!refreshAssets && await exists(file)) return;
    const bytes = await download(url).catch(error => {
      if (!fallback || error.status !== 404) throw error;
      return download(fallback);
    });
    if (!bytes.subarray(0, 8).equals(pngHeader)) throw new Error(`Invalid image: ${url}`);
    await atomicWrite(file, bytes);
  }

  await fs.mkdir(path.join(root, 'assets/sprites'), { recursive: true });
  let processed = 0;
  await mapLimit(pokemon, 12, async p => {
    const fileName = path.basename(p.image);
    const artwork = `assets/pokemon/${fileName}`;
    const originalUrl = `${sprites}/other/official-artwork/${fileName}`;
    if (await exists(path.join(root, artwork))) {
      p.image = artwork;
      await savePng(path.join(root, artwork), originalUrl);
    } else {
      await savePng(path.join(root, p.image), `${sprites}/${fileName}`, originalUrl);
    }
    processed++;
    if (processed % 100 === 0) console.log(`Images ready: ${processed}/${pokemon.length}`);
  });
  for (const category of ['physical', 'special', 'status']) {
    const file = path.join(root, 'assets/categories', `${category}.png`);
    await savePng(file, `https://raw.githubusercontent.com/Kori-San/pokespire/main/public/sprites/move-category/${category}.png`);
  }
}

async function refresh({ refreshAssets = false, csvDirectory } = {}) {
  const files = ['pokemon.csv', 'moves.csv', 'pokemon_species_names.csv', 'move_names.csv', 'types.csv',
    'move_damage_classes.csv', 'pokemon_species.csv', 'pokemon_types.csv', 'pokemon_moves.csv',
    'version_groups.csv', 'pokemon_move_methods.csv'];
  const sources = await mapLimit(files, 4, async name => {
    const bytes = csvDirectory ? await fs.readFile(path.join(csvDirectory, name)) : await download(`${CSV}/${name}`);
    return { name, sha: gitBlobSha(bytes), rows: parseCsv(bytes.toString('utf8')) };
  });
  const tables = Object.fromEntries(sources.map(({ name, rows }) => [name, rows]));
  const sourceFiles = sources.map(({ name, sha }) => ({ name, sha }));
  const snapshot = new Date().toISOString().slice(0, 10);
  const nationalNames = buildNameSnapshot(tables['pokemon_species.csv'], tables['pokemon_species_names.csv'],
    sourceFiles.filter(source => ['pokemon_species_names.csv', 'pokemon_species.csv'].includes(source.name)), snapshot);
  const data = buildQuizSnapshot(tables, nationalNames, sourceFiles, snapshot);
  console.log(`Loaded ${data.pokemon.length} Pokémon and ${data.moves.length} moves from ${VERSION}.`);
  await prepareImages(data.pokemon, refreshAssets);
  await atomicWrite(path.join(root, 'data/pokemon-data.json'), formatSnapshot(data));
  await atomicWrite(path.join(root, 'data/pokemon-names.json'), formatSnapshot(nationalNames));
  await buildOfflineData();
  console.log(`Published the JSON snapshot and offline bundle.`);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const csvDir = args.find(arg => arg.startsWith('--csv-dir='));
  refresh({ refreshAssets: args.includes('--assets'), csvDirectory: csvDir?.slice('--csv-dir='.length) }).catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
module.exports = { parseCsv, mapLimit, gitBlobSha, buildNameSnapshot, buildQuizSnapshot };
