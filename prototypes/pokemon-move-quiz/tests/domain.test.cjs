'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { MoveOrderPolicy, PokemonNameCatalog, QuizRound, QuizSession, seededRandom, normalizeAnswer } = require('../domain.js');
const data = require('../data/pokemon-data.json');
const names = require('../data/pokemon-names.json');
const order = new MoveOrderPolicy();
const mon = data.pokemon.find(p => p.id === 908);
const make = (pokemon = mon) => new QuizRound(pokemon, data.moves, order);
const level = (id, level, extra = {}) => ({ id, learn: [{ method: 'level-up', level, ...extra }] });
const special = id => ({ id, learn: [{ method: 'machine', level: 0 }] });

test('priority overlaps: ordinary level → special condition → same type → exclusive', () => {
  const catalog = [1,2,3,4,5,6,7].map(id => ({ id, name: String(id), type: [5,6,7].includes(id) ? 'grass' : 'normal' }));
  const pokemon = { types: ['grass'], signatureMoveIds: [7], moves: [level(7,1), special(6), level(5,2), special(4), level(3,30), level(2,5), level(1,0)] };
  assert.deepEqual(order.order(pokemon, catalog).map(m => m.id), [1,2,3,4,5,6,7]);
});
test('merge duplicate acquisition paths, prefer lowest level, then source order', () => {
  const catalog = [1,2,3].map(id => ({ id, type: 'normal' }));
  const pokemon = { types:['water'], moves:[special(1), level(1,40), level(1,3), level(2,3,{order:2}), level(3,3,{order:1})] };
  assert.deepEqual(order.order(pokemon,catalog).map(m=>m.id),[3,2,1]);
  assert.equal(order.order(pokemon,catalog).find(m=>m.id===1).level,3);
});
test('deterministic tie order does not depend on source list order', () => {
  const catalog = [1,2,3].map(id => ({ id, type: 'normal' }));
  assert.deepEqual(order.order({types:['water'],moves:[special(3),special(1),special(2)]},catalog).map(m=>m.id),[1,2,3]);
});
test('both types count as same-type moves', () => {
  const catalog = [{id:1,type:'fire'},{id:2,type:'flying'},{id:3,type:'normal'}];
  assert.deepEqual(order.order({types:['fire','flying'],moves:[level(1,1),level(2,2),level(3,99)]},catalog).map(m=>m.id),[3,1,2]);
});
test('reveal exactly one unique move per call and stop at exhaustion', () => {
  const round = make(); const seen = new Set();
  for (let i=0;i<mon.moves.length;i++) { const move=round.reveal(); assert.equal(move.sequence,i+1); assert.ok(!seen.has(move.id)); seen.add(move.id); }
  assert.equal(round.reveal(),null); assert.equal(round.snapshot().status,'active');
  assert.equal(round.guess(mon.name).kind,'correct');
});
test('no answer, acquisition method, level, or signature clues leak in active snapshots', () => {
  const round=make(); round.reveal(); const snapshot=round.snapshot();
  assert.equal(snapshot.answer,null);
  assert.deepEqual(Object.keys(snapshot.revealed[0]).sort(),['category','id','name','pp','sequence','type']);
});
test('Korean NFKC and whitespace normalization, English case matching', () => {
  assert.equal(make().guess(' 마 스 카 나 ').kind,'correct');
  assert.equal(make().guess(' MEOWSCARADA ').kind,'correct');
  assert.equal(make().guess('Ｍｅｏｗｓｃａｒａｄａ').kind,'correct');
  assert.equal(normalizeAnswer('  PikA-chu '),'pikachu');
  assert.equal(make().guess('마스카').kind,'wrong');
});
test('blank and duplicate guesses do not add attempts; wrong guesses allow retry', () => {
  const round=make();
  assert.equal(round.guess('   ').kind,'empty'); assert.equal(round.guess('---').kind,'empty');
  assert.equal(round.snapshot().attempts.length,0);
  assert.equal(round.guess('피카츄').kind,'wrong'); assert.equal(round.guess('피 카 츄').kind,'duplicate');
  assert.equal(round.snapshot().attempts.length,1);
  assert.equal(round.guess(mon.name).kind,'correct'); assert.equal(round.snapshot().answer.id,908);
});
test('finished rounds cannot reveal, guess, or change result', () => {
  const round=make(); round.reveal(); round.guess(mon.name);
  assert.equal(round.reveal(),null); assert.equal(round.giveUp(),false);
  assert.equal(round.guess('피카츄').kind,'finished'); assert.equal(round.snapshot().status,'solved');
});
test('giving up reveals the name and image and permanently ends this round', () => {
  const round=make(); assert.equal(round.giveUp(),true);
  const snapshot=round.snapshot(); assert.equal(snapshot.status,'given-up');
  assert.equal(snapshot.answer.name,mon.name); assert.equal(snapshot.answer.image,mon.image);
  assert.equal(round.guess(mon.name).kind,'finished'); assert.equal(round.reveal(),null);
});
test('snapshots and revealed records cannot mutate the round', () => {
  const round=make(); const move=round.reveal(); move.name='changed';
  const snapshot=round.snapshot(); snapshot.revealed[0].name='changed'; snapshot.attempts.push('injected');
  assert.notEqual(round.snapshot().revealed[0].name,'changed'); assert.deepEqual(round.snapshot().attempts,[]);
  round.giveUp(); round.snapshot().answer.types.push('injected');
  assert.ok(!round.snapshot().answer.types.includes('injected'));
});
function session(seed='test') { return new QuizSession(data.pokemon,seededRandom(seed),make); }
function deck(seed,count) { const game=session(seed); const result=[]; for(let i=0;i<count;i++){const round=game.next(); round.giveUp(); game.complete(); result.push(round.snapshot().answer.id);} return result; }
test('same seed repeats the same rounds; different seeds change the deck', () => {
  const count = data.pokemon.length;
  assert.deepEqual(deck('detective',count*2),deck('detective',count*2)); assert.notDeepEqual(deck('detective',count),deck('other',count));
});
test('every species appears once per cycle and cycle boundaries do not repeat', () => {
  const ids=deck('boundary',data.pokemon.length*4);
  for(let start=0;start<ids.length;start+=data.pokemon.length) assert.equal(new Set(ids.slice(start,start+data.pokemon.length)).size,data.pokemon.length);
  for(let i=1;i<ids.length;i++) assert.notEqual(ids[i],ids[i-1]);
});
test('session counts success once and cannot skip unfinished rounds', () => {
  const game=session(); const round=game.next(); assert.throws(()=>game.next(),/Finish/);
  game.complete(); assert.equal(game.snapshot().completed,0);
  round.giveUp(); game.complete(); game.complete(); assert.equal(game.snapshot().completed,1); assert.equal(game.snapshot().solved,0);
  const second=game.next(); const answer=deck('test',2)[1];
  second.guess(data.pokemon.find(p=>p.id===answer).name); game.complete(); game.complete();
  assert.deepEqual(game.snapshot(),{roundNumber:2,solved:1,completed:2,poolSize:data.pokemon.length});
});
test('reject empty question pools and empty learnsets', () => {
  assert.throws(()=>new QuizSession([],seededRandom('a'),make),/Empty/);
  assert.throws(()=>new QuizRound({...mon,moves:[]},data.moves,order),/at least one/);
});
test('all bundled Pokémon have complete local assets and valid move data', () => {
  assert.ok(data.pokemon.length >= 700);
  assert.equal(data.pokemon.length, data.meta.pokemonCount);
  assert.equal(data.moves.length, data.meta.moveCount);
  assert.equal(new Set(data.pokemon.map(pokemon => pokemon.id)).size, data.pokemon.length);
  const moves=new Map(data.moves.map(m=>[m.id,m]));
  assert.equal(moves.size, data.moves.length);
  for(const move of moves.values()) { assert.ok(move.name); assert.ok(Number.isInteger(move.pp)&&move.pp>0); assert.ok(['physical','special','status'].includes(move.category)); }
  for(const pokemon of data.pokemon){
    assert.ok(pokemon.name&&pokemon.englishName&&pokemon.moves.length);
    const png=fs.readFileSync(path.join(__dirname,'..',pokemon.image)); assert.equal(png.subarray(1,4).toString(),'PNG');
    assert.equal(new Set(pokemon.moves.map(m=>m.id)).size,pokemon.moves.length);
    for(const move of pokemon.moves) { assert.ok(moves.has(move.id)); assert.ok(move.learn.length); }
    const sorted=order.order(pokemon,data.moves);
    for(let i=1;i<sorted.length;i++) assert.ok(sorted[i].group>=sorted[i-1].group);
    const signature=sorted.filter(m=>pokemon.signatureMoveIds.includes(m.id));
    if(signature.length) assert.deepEqual(sorted.slice(-signature.length).map(m=>m.id),signature.map(m=>m.id));
  }
});
test('all roster members accept Korean and English answers and reveal their own image', () => {
  const catalog = new PokemonNameCatalog(names.pokemon);
  for(const pokemon of data.pokemon){
    for (const name of [pokemon.name, pokemon.englishName]) {
      const round = new QuizRound(pokemon, data.moves, order, catalog);
      assert.equal(round.guess(name).kind, 'correct', name);
      assert.equal(round.snapshot().answer.image, pokemon.image);
    }
  }
});
test('known learnset facts and true signature moves agree with the data', () => {
  const pikachu=data.pokemon.find(p=>p.id===25);
  const thunderShock=data.moves.find(m=>m.slug==='thunder-shock');
  assert.equal(thunderShock.name,'전기쇼크'); assert.equal(thunderShock.category,'special'); assert.equal(thunderShock.pp,30);
  assert.ok(pikachu.moves.some(m=>m.id===thunderShock.id));
  assert.deepEqual(mon.signatureMoveIds,[870]); assert.equal(order.order(mon,data.moves).at(-1).name,'트릭플라워');
  assert.deepEqual(pikachu.signatureMoveIds,[]); // Volt Tackle is shared with its evolution family.
});
test('damage category icons are complete PNG files', () => {
  for(const category of ['physical','special','status']) {
    const png=fs.readFileSync(path.join(__dirname,'../assets/categories',`${category}.png`));
    assert.equal(png.subarray(1,4).toString(),'PNG'); assert.ok(png.length>100);
  }
});
