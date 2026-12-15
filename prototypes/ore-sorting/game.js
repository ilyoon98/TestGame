"use strict";

const OreSorting = (() => {
  const catalog = typeof module === "object" ? require("./catalog") : OreCatalog;
  const batch = typeof module === "object" ? require("./batch") : OreBatch;
  const { RULES, AUGMENTS, EQUIPMENT } = catalog;

  function randomFrom(seed) {
    let state = (seed >>> 0) || 0x6d2b79f5;
    return () => {
      state ^= state << 13;
      state ^= state >>> 17;
      state ^= state << 5;
      return (state >>> 0) / 4294967296;
    };
  }

  function shuffle(items, random) {
    const order = items.slice();
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    return order;
  }

  function stageGoal(round) {
    return RULES.goals[round - 1] ?? Math.min(Number.MAX_SAFE_INTEGER,
      RULES.goals.at(-1) * 5 ** (round - RULES.goals.length));
  }

  class OreSortingRun {
    #seed;
    #rerollRandom;
    #rewardRandom;
    #phase = "opening";
    #turn = 1;
    #cash = RULES.startingCash;
    #owned = [];
    #augments = [];
    #picks = [];
    #alternatives = [];
    #rerolledPicks = new Set();
    #offers = [];
    #purchases = [];
    #rerolls = 0;
    #pending = null;
    #history = [];
    #checkpoint = null;

    constructor(seed) {
      this.#seed = Number(seed) >>> 0;
      this.#rerollRandom = randomFrom(Math.imul(this.#seed ^ 0xbec65da9, 0x85ebca6b));
      this.#rewardRandom = randomFrom(Math.imul(this.#seed ^ 0x7f4a7c15, 0x9e3779b1));
      this.#offerAugments("opening");
    }

    get #round() { return Math.ceil(this.#turn / RULES.roundLength); }
    get #items() { return [...this.#augments, ...this.#owned]; }
    #restockCandidates() {
      return EQUIPMENT.filter(item => !this.#owned.includes(item) && !this.#offers.includes(item));
    }
    #shopRerollCost() { return (RULES.shopRerollBase + this.#rerolls * RULES.shopRerollStep) * 4 ** (this.#round - 1); }
    #cost(item) {
      const installedAtOpening = this.#owned.length - this.#purchases.length;
      return item.cost * 4 ** (this.#round - 1) * 2 ** Math.floor(installedAtOpening / 3);
    }

    snapshot() {
      const setup = batch.profile(this.#items);
      return Object.freeze({
        seed: this.#seed, phase: this.#phase, turn: this.#turn, cash: this.#cash,
        round: this.#round, goal: stageGoal(this.#round), roundTurn: (this.#turn - 1) % RULES.roundLength + 1,
        augments: Object.freeze(this.#augments.slice()), minerals: setup.minerals, threshold: setup.threshold,
        owned: Object.freeze(this.#owned.slice()),
        offers: Object.freeze(this.#offers.map(item => {
          const sold = this.#owned.includes(item);
          const preview = item.type === "공급" && !sold ? batch.profile([...this.#items, item]).minerals : null;
          return Object.freeze({ ...item, preview, sold, cost: this.#cost(item) });
        })),
        bought: this.#purchases.at(-1) ?? null, shopRerollCost: this.#shopRerollCost(),
        canRerollShop: this.#phase === "ready" && this.#restockCandidates().length > 0 && this.#cash >= this.#shopRerollCost(),
        picks: Object.freeze(this.#picks.map((pick, index) => Object.freeze({
          ...pick, canReroll: !this.#rerolledPicks.has(index) && this.#alternatives.length > 0,
        }))),
        history: Object.freeze(this.#history.slice()), checkpoint: this.#checkpoint,
      });
    }

    #offerAugments(phase) {
      const roll = this.#rewardRandom();
      const opening = phase === "opening";
      const tier = (phase === "reward" && this.#round === 1) || roll < (this.#round === 1 ? .05 : .15) ? "legendary"
        : roll < (opening ? .30 : this.#round === 1 ? .40 : .60) ? "rare" : "normal";
      const available = key => AUGMENTS.filter(a => a.tier === key && !this.#augments.includes(a));
      let pool = available(tier);
      // A very long endless run can exhaust a tier. Keep each offer homogeneous.
      if (pool.length < 3) pool = ["legendary", "rare", "normal"].map(available).find(p => p.length >= 3) ?? [];
      if (!pool.length) {
        if (phase === "reward") this.#turn++;
        this.#beginTurn();
        return;
      }
      this.#alternatives = shuffle(pool, this.#rewardRandom);
      this.#picks = this.#alternatives.splice(0, 3);
      this.#rerolledPicks.clear();
      this.#phase = phase;
    }

    rerollAugment(index) {
      if (!Number.isInteger(index) || !this.#picks[index] || this.#rerolledPicks.has(index) || !this.#alternatives.length) return false;
      this.#picks[index] = this.#alternatives.pop();
      this.#rerolledPicks.add(index);
      return true;
    }

    chooseAugment(id) {
      const pick = this.#picks.find(option => option.id === id);
      if (!pick) return false;
      this.#augments.push(pick);
      if (this.#phase === "reward") this.#turn++;
      this.#picks = [];
      this.#beginTurn();
      return true;
    }

    #beginTurn() {
      this.#purchases = [];
      this.#rerolls = 0;
      const random = randomFrom(Math.imul(this.#seed, 0x9e3779b1) ^ Math.imul(this.#turn, 0x85ebca6b));
      this.#offers = shuffle(EQUIPMENT, random).filter(item => !this.#owned.includes(item)).slice(0, RULES.shopSize);
      this.#phase = "ready";
    }

    buy(id) {
      const item = this.#offers.find(offer => offer.id === id);
      if (this.#phase !== "ready" || !item || this.#owned.includes(item) || this.#cash < this.#cost(item)) return false;
      this.#cash -= this.#cost(item);
      this.#owned.push(item);
      this.#purchases.push(item);
      return true;
    }

    rerollShop() {
      const changed = this.#restockCandidates();
      const cost = this.#shopRerollCost();
      if (this.#phase !== "ready" || !changed.length || this.#cash < cost) return false;
      const retained = this.#offers.filter(item => !this.#owned.includes(item));
      this.#offers = [...shuffle(changed, this.#rerollRandom), ...shuffle(retained, this.#rerollRandom)].slice(0, RULES.shopSize);
      this.#cash -= cost;
      this.#rerolls++;
      return true;
    }

    startSorting() {
      if (this.#phase !== "ready") return null;
      const random = randomFrom(Math.imul(this.#seed ^ 0x5be0cd19, 0x85ebca6b) ^ Math.imul(this.#turn, 0x9e3779b1));
      const { minerals } = batch.profile(this.#items);
      const ores = Array.from({ length: RULES.oreCount }, () => batch.draw(random(), minerals));
      this.#pending = batch.processBatch(ores, this.#items, this.#turn, random);
      this.#phase = "sorting";
      return this.#pending.events;
    }

    settle() {
      if (this.#phase !== "sorting") return null;
      const result = Object.freeze({ ...this.#pending, purchases: Object.freeze(this.#purchases.slice()) });
      this.#cash += result.revenue;
      const { events, ...summary } = result;
      this.#history.push(Object.freeze(summary));
      this.#pending = null;
      this.#phase = "review";
      return result;
    }

    advance() {
      if (this.#phase !== "review") return false;
      if (this.#turn % RULES.roundLength === 0) {
        const goal = stageGoal(this.#round);
        const missing = Math.max(0, goal - this.#cash);
        this.#checkpoint = Object.freeze({ goal, missing });
        if (missing) this.#phase = "failed";
        else {
          this.#cash -= goal;
          if (this.#round === RULES.finalRound) this.#phase = "complete";
          else this.#offerAugments("reward");
        }
      } else {
        this.#turn++;
        if (this.#turn % RULES.roundLength === 2) this.#offerAugments("buildup");
        else this.#beginTurn();
      }
      return true;
    }

    continueEndless() {
      if (this.#phase !== "complete") return false;
      this.#offerAugments("reward");
      return true;
    }
  }

  return Object.freeze({ ...catalog, OreSortingRun, stageGoal });
})();
if (typeof module === "object") module.exports = OreSorting;
