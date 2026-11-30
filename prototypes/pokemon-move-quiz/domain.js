(function (root) {
  'use strict';

  const normalizeAnswer = value => String(value ?? '').normalize('NFKC')
    .toLocaleLowerCase('en-US').replace(/[\s\-_.·'’]/gu, '');

  function seededRandom(seed) {
    let state = 2166136261;
    for (const char of String(seed)) state = Math.imul(state ^ char.charCodeAt(0), 16777619);
    if (!state) state = 1;
    return () => {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }

  class MoveOrderPolicy {
    order(pokemon, moveCatalog) {
      const catalog = new Map(moveCatalog.map(move => [move.id, move]));
      const signatures = new Set(pokemon.signatureMoveIds ?? []);
      const unique = new Map();
      for (const entry of pokemon.moves) {
        const previous = unique.get(entry.id);
        unique.set(entry.id, { id: entry.id, learn: [...(previous?.learn ?? []), ...entry.learn] });
      }
      const ranked = [...unique.values()].map(entry => {
        const move = catalog.get(entry.id);
        if (!move) throw new Error(`Unknown move: ${entry.id}`);
        const levels = entry.learn.filter(source => source.method === 'level-up')
          .sort((a, b) => a.level - b.level || (a.order ?? Infinity) - (b.order ?? Infinity));
        const level = levels[0]?.level ?? Infinity;
        const group = signatures.has(entry.id) ? 3 : pokemon.types.includes(move.type) ? 2 : levels.length ? 0 : 1;
        return { ...move, group, level, sourceOrder: levels[0]?.order ?? Infinity };
      });
      return ranked.sort((a, b) => a.group - b.group || a.level - b.level || a.sourceOrder - b.sourceOrder || a.id - b.id);
    }
  }

  class PokemonNameCatalog {
    #names = new Map();
    constructor(pokemon) {
      for (const entry of pokemon) {
        for (const name of [entry.name, entry.englishName, entry.slug].filter(Boolean)) {
          this.#names.set(normalizeAnswer(name), entry.id);
        }
      }
    }
    resolve(value) { return this.#names.get(normalizeAnswer(value)) ?? null; }
  }

  class QuizRound {
    #pokemon; #moves; #names; #guessedIds = new Set(); #revealed = 0; #attempts = []; #status = 'active';

    constructor(pokemon, moveCatalog, orderPolicy, names = null) {
      this.#pokemon = pokemon;
      this.#names = names;
      this.#moves = orderPolicy.order(pokemon, moveCatalog);
      if (!this.#moves.length) throw new Error('A quiz requires at least one move.');
    }

    reveal() {
      if (this.#status !== 'active' || this.#revealed >= this.#moves.length) return null;
      const move = this.#moves[this.#revealed++];
      return this.#publicMove(move, this.#revealed);
    }

    guess(value) {
      if (this.#status !== 'active') return { kind: 'finished' };
      const guess = String(value ?? '').trim().slice(0, 40);
      const normalized = normalizeAnswer(guess);
      if (!normalized) return { kind: 'empty' };
      const speciesId = this.#names?.resolve(guess);
      if (this.#names && speciesId === null) return { kind: 'invalid-name' };
      if (speciesId && this.#guessedIds.has(speciesId)) return { kind: 'duplicate' };
      if (this.#attempts.some(attempt => normalizeAnswer(attempt) === normalized)) return { kind: 'duplicate' };
      this.#attempts.push(guess);
      if (speciesId) this.#guessedIds.add(speciesId);
      if (speciesId === this.#pokemon.id || [this.#pokemon.name, this.#pokemon.englishName].some(name => normalizeAnswer(name) === normalized)) {
        this.#status = 'solved';
        return { kind: 'correct' };
      }
      return { kind: 'wrong' };
    }

    giveUp() {
      if (this.#status !== 'active') return false;
      this.#status = 'given-up';
      return true;
    }

    #publicMove(move, sequence) {
      const { id, name, type, pp, category } = move;
      return { id, name, type, pp, category, sequence };
    }

    snapshot() {
      return {
        status: this.#status,
        totalMoves: this.#moves.length,
        revealed: this.#moves.slice(0, this.#revealed).map((move, index) => this.#publicMove(move, index + 1)),
        attempts: [...this.#attempts],
        answer: this.#status === 'active' ? null : {
          id: this.#pokemon.id, name: this.#pokemon.name, englishName: this.#pokemon.englishName,
          types: [...this.#pokemon.types], image: this.#pokemon.image,
        },
      };
    }
  }

  class QuizSession {
    #pool; #random; #makeRound; #deck = []; #round = null;
    #number = 0; #solved = 0; #completed = 0; #counted = false; #lastId = null;

    constructor(pool, random, makeRound) {
      if (!pool.length) throw new Error('Empty question pool.');
      this.#pool = [...pool]; this.#random = random; this.#makeRound = makeRound;
    }

    next() {
      if (this.#round?.snapshot().status === 'active') throw new Error('Finish the current round first.');
      if (!this.#deck.length) {
        this.#deck = [...this.#pool];
        for (let i = this.#deck.length - 1; i > 0; i--) {
          const j = Math.floor(this.#random() * (i + 1));
          [this.#deck[i], this.#deck[j]] = [this.#deck[j], this.#deck[i]];
        }
        if (this.#deck.length > 1 && this.#deck.at(-1).id === this.#lastId) {
          [this.#deck[0], this.#deck[this.#deck.length - 1]] = [this.#deck.at(-1), this.#deck[0]];
        }
      }
      const pokemon = this.#deck.pop();
      this.#lastId = pokemon.id;
      this.#round = this.#makeRound(pokemon);
      this.#number++; this.#counted = false;
      return this.#round;
    }

    complete() {
      const status = this.#round?.snapshot().status;
      if (!status || status === 'active' || this.#counted) return;
      this.#completed++;
      if (status === 'solved') this.#solved++;
      this.#counted = true;
    }

    snapshot() {
      return { roundNumber: this.#number, solved: this.#solved, completed: this.#completed, poolSize: this.#pool.length };
    }
  }

  const api = { normalizeAnswer, seededRandom, MoveOrderPolicy, PokemonNameCatalog, QuizRound, QuizSession };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokeQuizDomain = api;
})(globalThis);
