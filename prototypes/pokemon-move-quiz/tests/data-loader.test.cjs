'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const quiz = require('../data/pokemon-data.json');
const names = require('../data/pokemon-names.json');
const root = path.join(__dirname, '..');
const loader = fs.readFileSync(path.join(root, 'data-loader.js'), 'utf8');

async function openQuiz({ protocol, fetch, append }) {
  const elements = { 'game-layout': { hidden: true }, 'startup-error': { hidden: true } };
  const calls = [];
  const errors = [];
  const events = {};
  const context = vm.createContext({
    location: { protocol },
    fetch,
    document: {
      head: { append(script) { append(script, context, events); } },
      createElement: () => ({ addEventListener(name, listener) { events[name] = listener; } }),
      getElementById: id => elements[id],
    },
    startPokemonQuiz: (...args) => calls.push(args),
    console: { error: value => errors.push(value) },
  });
  vm.runInContext(loader, context);
  await new Promise(resolve => setImmediate(resolve));
  return { elements, calls, errors };
}

test('HTTP boot reads the quiz and name JSON files', async () => {
  const requests = [];
  const result = await openQuiz({
    protocol: 'http:',
    async fetch(file) {
      requests.push(file);
      return { ok: true, json: async () => file.endsWith('pokemon-data.json') ? quiz : names };
    },
  });
  assert.deepEqual(requests, ['data/pokemon-data.json', 'data/pokemon-names.json']);
  assert.deepEqual(result.calls, [[quiz, names]]);
  assert.equal(result.elements['game-layout'].hidden, false);
  assert.equal(result.errors.length, 0);
});

test('double-click boot loads the exact JSON snapshots without fetch', async () => {
  const result = await openQuiz({
    protocol: 'file:',
    fetch: () => assert.fail('file boot attempted fetch'),
    append(script, context, events) {
      assert.equal(script.src, 'data/offline-data.js');
      vm.runInContext(fs.readFileSync(path.join(root, script.src), 'utf8'), context);
      events.load();
    },
  });
  assert.equal(result.calls.length, 1);
  const [[offlineQuiz, offlineNames]] = result.calls;
  // Compare JSON values across the two VM realms.
  assert.equal(JSON.stringify(offlineQuiz), JSON.stringify(quiz));
  assert.equal(JSON.stringify(offlineNames), JSON.stringify(names));
  assert.equal(result.elements['game-layout'].hidden, false);
  assert.equal(result.errors.length, 0);
});

test('a failed JSON request leaves the quiz hidden and shows an error', async () => {
  const result = await openQuiz({ protocol: 'http:', fetch: async () => ({ ok: false, status: 404 }) });
  assert.equal(result.calls.length, 0);
  assert.equal(result.elements['game-layout'].hidden, true);
  assert.equal(result.elements['startup-error'].hidden, false);
  assert.equal(result.errors.length, 1);
});
