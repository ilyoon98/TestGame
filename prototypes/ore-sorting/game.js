"use strict";

const OreSorting = (() => {
  const catalog = typeof module === "object" ? require("./catalog") : OreCatalog;
  const batch = typeof module === "object" ? require("./batch") : OreBatch;
  const { RULES, AUGMENTS, EQUIPMENT, PROCESSES, SLOT_KIT } = catalog;
  // A stage contract uses the same weight modifier as a vein, with separate ownership.
  const contracts = EQUIPMENT.filter(item=>item.type==="공급").map(item=>Object.freeze({
    id:"focus-"+item.mineral, mineral:item.mineral, mods:item.mods, name:item.name+" 집중",
  }));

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
    if (round <= RULES.finalRound) return RULES.goals[round - 1];
    const n = round - RULES.finalRound;
    const bonus = n ** Math.max(0, n - 3);
    const step = n + Math.max(0, n - 7);
    const target = RULES.goals.at(-1) * (3 * 1.25 ** (step - 1)) ** step * bonus;
    return Math.min(Number.MAX_SAFE_INTEGER, Math.ceil(target / 1000) * 1000);
  }

  function slotPrice(average, minimum, rate) {
    return Math.max(minimum, Math.ceil(average * rate / 100));
  }

  class OreSortingRun {
    #seed;
    #rerollRandom;
    #rewardRandom;
    #phase = "opening";
    #turn = 1;
    #cash = RULES.startingCash;
    #owned = [];
    #special = new Set();
    #expansions = 0;
    #average = 0;
    #training = {};
    #reservation = null;
    #carry = 0;
    #motor = null;
    #focus = null;
    #couponRound = 0;
    #paidRolls = 0;
    #kitInstalled = false;
    #retired = [];
    #openingCount = 0;
    #augments = [];
    #picks = [];
    #alternatives = [];
    #rerolledPicks = new Set();
    #offers = [];
    #bookedShelf = null;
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
    #active(item) { return this.#special.has(item.id) ? PROCESSES[item.id] : item; }
    get #items() {
      const items = [...this.#augments, ...this.#owned.map(item => this.#active(item))];
      if (this.#focus) items.push(this.#focus);
      return items;
    }
    get #focusCost() {
      if (this.#phase !== "ready" || this.#round < RULES.focusStage || this.#focus) return null;
      const minimum = Math.ceil(stageGoal(this.#round) * RULES.focusGoalRate / 100);
      return slotPrice(this.#average, minimum, RULES.focusAverageRate);
    }
    #has(id) { return this.#augments.some(a => a.id === id); }
    get #capacity() {
      return RULES.baseSlots + this.#expansions + (this.#kitInstalled ? SLOT_KIT.slots : 0)
        - (this.#has("dual") ? 2 : 0) - Number(!!this.#motor);
    }
    get #expansionCost() {
      const floor = RULES.expansionFloors[this.#expansions];
      return floor == null ? null : slotPrice(this.#average, floor, RULES.expansionRates[this.#expansions]);
    }
    #sold(item) {
      return item === SLOT_KIT ? this.#kitInstalled : this.#owned.includes(item) || this.#retired.includes(item);
    }
    #drawStock(items, turn, bonus, rerolls = 0) {
      const offers = items.slice(0, RULES.shopSize + bonus);
      // Independent draw so finding a kit never uses an ore, reward or shop shuffle roll.
      const roll = randomFrom(Math.imul(this.#seed ^ 0x1e7a5c47, 0x85ebca6b)
        ^ Math.imul(turn, 0x9e3779b1) ^ Math.imul(rerolls, 0x27d4eb2d));
      if (turn >= 2 && !this.#kitInstalled && (!rerolls || !this.#offers.includes(SLOT_KIT)) && roll() < RULES.kitChance) {
        offers[Math.max(0, offers.length - 1)] = SLOT_KIT;
      }
      return offers;
    }
    #openingShelf(turn, bonus = 0) {
      const random = randomFrom(Math.imul(this.#seed, 0x9e3779b1) ^ Math.imul(turn, 0x85ebca6b));
      // Retired equipment is only excluded for the rest of its own turn.
      return this.#drawStock(shuffle(EQUIPMENT, random).filter(item => !this.#owned.includes(item)),turn,bonus);
    }
    #restockCandidates() {
      return EQUIPMENT.filter(item => !this.#sold(item) && !this.#offers.includes(item));
    }
    #shopRerollCost() {
      if (this.#has("coupon") && this.#couponRound !== this.#round) return 0;
      return (RULES.shopRerollBase + this.#paidRolls * RULES.shopRerollStep) * 4 ** (this.#round - 1);
    }
    #cost(item, round = this.#round, installed = this.#openingCount) {
      const base = item.cost * 4 ** (round - 1);
      if (item === SLOT_KIT) return slotPrice(this.#average, base, RULES.kitRate);
      return base * 2 ** Math.floor(installed / 3);
    }

    // Remaining cash can fund shopping, but each stage must produce its own sales.
    // Only settled turns are archived. Crossing the boundary resets sales even
    // when the previous stage ended with a very large balance.
    get #stageRevenue() {
      const start = (this.#round-1) * RULES.roundLength;
      return this.#history.slice(-RULES.roundLength).reduce((sum,entry)=>entry.turn > start ? sum+entry.revenue : sum,0);
    }

    get #submittable() {
      return Math.min(this.#cash,this.#stageRevenue);
    }

    get #early() {
      const used = (this.#turn - 1) % RULES.roundLength;
      const goal = stageGoal(this.#round);
      if (this.#phase !== "ready" || !used || this.#submittable < goal) return null;
      return Object.freeze({ skipped: RULES.roundLength - used, remaining: this.#cash - goal });
    }

    snapshot() {
      const setup = batch.profile(this.#items, this.#training, this.#turn);
      return Object.freeze({
        seed: this.#seed, phase: this.#phase, turn: this.#turn, cash: this.#cash,
        stageRevenue: this.#stageRevenue, submittable: this.#submittable,
        focus: this.#focus?.mineral ?? null, focusCost: this.#focusCost,
        round: this.#round, goal: stageGoal(this.#round), roundTurn: (this.#turn - 1) % RULES.roundLength + 1,
        augments: Object.freeze(this.#augments.slice()), minerals: setup.minerals, threshold: setup.threshold,
        refeed: setup.refeed, owned: Object.freeze(this.#owned.slice()),
        specialBins: Object.freeze([...this.#special]),
        capacity: this.#capacity, kitInstalled: this.#kitInstalled,
        expansionCost: this.#expansionCost, expansionRate: RULES.expansionRates[this.#expansions],
        expansionFloor: RULES.expansionFloors[this.#expansions],
        average: this.#average, motor: this.#motor, reservation: this.#reservation, carry: this.#carry,
        training: Object.freeze({ ...this.#training }), paidRolls: this.#paidRolls,
        dualDrops: Math.max(0, this.#owned.length - this.#capacity - Number(!!this.#motor) + 2),
        offers: Object.freeze(this.#offers.map(item => {
          const sold = this.#sold(item);
          const needsSwap = !sold && item !== SLOT_KIT && this.#owned.length === this.#capacity;
          const preview = item.type === "공급" && !sold && !needsSwap ? batch.profile([...this.#items, item], this.#training, this.#turn).minerals : null;
          return Object.freeze({ ...item, preview, sold, needsSwap, cost: this.#cost(item) });
        })),
        bought: this.#purchases.at(-1) ?? null, shopRerollCost: this.#shopRerollCost(),
        canRerollShop: this.#phase === "ready" && this.#restockCandidates().length > 0 && this.#cash >= this.#shopRerollCost(),
        picks: Object.freeze(this.#picks.map((pick, index) => Object.freeze({
          ...pick, canReroll: !this.#rerolledPicks.has(index) && this.#alternatives.length > 0,
        }))),
        history: Object.freeze(this.#history.slice()), checkpoint: this.#checkpoint, early: this.#early,
      });
    }

    #offerAugments(phase) {
      const roll = this.#rewardRandom();
      const opening = phase === "opening";
      const tier = (phase === "reward" && this.#round === 1) || roll < (this.#round === 1 ? .05 : .15) ? "legendary"
        : roll < (opening ? .30 : this.#round === 1 ? .40 : .60) ? "rare" : "normal";
      const canRefine = this.#augments.some(a => a.mods.refeed) && !this.#has("perfect");
      const available = key => AUGMENTS.filter(a => a.tier === key && !this.#augments.includes(a)
        && (!a.requiresRefeed || canRefine)
        && (!a.mods.overgrowth || this.#augments.some(item => item.mods.carry))
        && !(a.id === "culture" && this.#has("evergreen")));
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

    chooseAugment(id, drop = []) {
      const pick = this.#picks.find(option => option.id === id);
      if (!pick) return false;
      if (pick.mods.dual) {
        const needed = this.snapshot().dualDrops;
        const keep = this.#owned.filter(item => !drop.includes(item.id));
        if (drop.length !== needed || this.#owned.length - keep.length !== needed) return false;
        this.#motor = null;
        for (const id of drop) this.#special.delete(id);
        this.#owned = keep;
        this.#augments.push(...this.#picks.filter(a => a !== pick));
      } else if (drop.length) return false;
      this.#augments.push(pick);
      if (this.#phase === "reward") this.#turn++;
      this.#picks = [];
      this.#beginTurn();
      return true;
    }

    #beginTurn() {
      this.#purchases = [];
      this.#retired = [];
      this.#openingCount = this.#owned.length;
      this.#rerolls = 0;
      this.#paidRolls = 0;
      this.#offers = this.#bookedShelf ?? this.#openingShelf(this.#turn);
      this.#bookedShelf = null;
      this.#phase = "ready";
    }

    previewFocus(mineral) {
      const contract = contracts.find(item=>item.mineral===mineral);
      if (!contract || this.#focusCost === null) return null;
      return batch.profile([...this.#items, contract], this.#training, this.#turn).minerals;
    }

    focusVein(mineral) {
      const contract = contracts.find(item=>item.mineral===mineral);
      const cost = this.#focusCost;
      if (!contract || cost === null || this.#cash < cost) return false;
      this.#cash -= cost;
      this.#focus = contract;
      this.#purchases.push(Object.freeze({ name:contract.name, cost }));
      return true;
    }

    expandSlots() {
      const cost = this.#expansionCost;
      if (this.#phase !== "ready" || cost === null || this.#cash < cost) return false;
      this.#cash -= cost;
      this.#expansions++;
      this.#purchases.push(Object.freeze({ name: "설비 칸 +1", cost }));
      return true;
    }

    previewSwap(id, retiredId) {
      const next = this.#offers.find(item => item.id === id);
      const retired = this.#owned.find(item => item.id === retiredId);
      if (this.#phase !== "ready" || !next || next === SLOT_KIT || this.#sold(next) ||
          !retired || this.#owned.length !== this.#capacity) return null;
      return batch.profile([...this.#items.filter(item => item !== this.#active(retired)), next], this.#training, this.#turn).minerals;
    }

    #installedBin(id) {
      return this.#phase === "ready" && PROCESSES[id] && this.#owned.find(item => item.id === id);
    }

    binOptions(id) {
      const bin = this.#installedBin(id);
      if (!bin) return null;
      const others = this.#items.filter(item => item !== this.#active(bin));
      return Object.freeze([bin, PROCESSES[id]].map(item => {
        const setup = batch.profile([...others, item], this.#training, this.#turn);
        const base = setup.minerals.find(m => m.id === bin.mineral).base;
        return Object.freeze({ item, base, active: this.#active(bin) === item });
      }));
    }

    configureBin(id, special) {
      if (typeof special !== "boolean" || !this.#installedBin(id)) return false;
      if (special) this.#special.add(id);
      else this.#special.delete(id);
      return true;
    }

    connectMotor(id) {
      if (this.#phase !== "ready" || !this.#has("motor")) return false;
      if (id === null && this.#motor) {
        this.#motor = null;
        return true;
      }
      if ((!this.#motor && this.#owned.length >= this.#capacity) ||
          !this.#owned.some(item => item.id === id && item.motorKey)) return false;
      this.#motor = id;
      return true;
    }

    buy(id, retiredId) {
      const item = this.#offers.find(offer => offer.id === id);
      if (this.#phase !== "ready" || !item || this.#sold(item) || this.#cash < this.#cost(item)) return false;
      const swap = item !== SLOT_KIT && this.#owned.length === this.#capacity;
      const index = this.#owned.findIndex(old => old.id === retiredId);
      if (swap ? index < 0 : retiredId !== undefined) return false;
      this.#cash -= this.#cost(item);
      if (item === SLOT_KIT) this.#kitInstalled = true;
      else if (swap) {
        if (this.#motor === retiredId) this.#motor = null;
        this.#special.delete(retiredId);
        this.#retired.push(this.#owned[index]);
        this.#owned[index] = item;
      } else this.#owned.push(item);
      this.#purchases.push(item);
      return true;
    }

    rerollShop() {
      const changed = this.#restockCandidates();
      const cost = this.#shopRerollCost();
      if (this.#phase !== "ready" || !changed.length || this.#cash < cost) return false;
      const retained = this.#offers.filter(item => item !== SLOT_KIT && !this.#sold(item));
      this.#cash -= cost;
      if (cost === 0) this.#couponRound = this.#round;
      else this.#paidRolls++;
      this.#rerolls++;
      const bonus = (this.#turn - 1) % RULES.roundLength === 0 && !this.#paidRolls
        ? this.#checkpoint?.skipped ?? 0 : 0;
      this.#offers = this.#drawStock([...shuffle(changed, this.#rerollRandom), ...shuffle(retained, this.#rerollRandom)],
        this.#turn, bonus, this.#rerolls);
      return true;
    }

    startSorting() {
      if (this.#phase !== "ready") return null;
      const random = randomFrom(Math.imul(this.#seed ^ 0x5be0cd19, 0x85ebca6b) ^ Math.imul(this.#turn, 0x9e3779b1));
      const { minerals } = batch.profile(this.#items, this.#training, this.#turn);
      const ores = Array.from({ length: RULES.oreCount }, () => batch.draw(random(), minerals));
      if (this.#reservation) ores.fill(this.#reservation, 0, 3);
      this.#pending = batch.processBatch(ores, this.#items, this.#turn, random, {
        reserved: this.#reservation ? 3 : 0, training: this.#training, paidRolls: this.#paidRolls,
        empty: this.#capacity - this.#owned.length, motor: this.#motor, carry: this.#carry,
      });
      this.#phase = "sorting";
      return this.#pending.events;
    }

    settle() {
      if (this.#phase !== "sorting") return null;
      const result = Object.freeze({ ...this.#pending, purchases: Object.freeze(this.#purchases.slice()),
        specialBins: Object.freeze([...this.#special]) });
      this.#cash += result.revenue;
      if (result.trained) this.#training[result.trained] = Math.min(5, (this.#training[result.trained] ?? 0) + 1);
      this.#reservation = result.reservation;
      this.#carry = result.nextCarry;
      const { events, ...summary } = result;
      this.#history.push(Object.freeze(summary));
      const recent = this.#history.slice(-RULES.roundLength);
      this.#average = recent.reduce((sum, entry) => sum + entry.revenue, 0) / recent.length;
      this.#pending = null;
      this.#phase = "review";
      return result;
    }

    submissionPreview() {
      const offer = this.#early;
      if (!offer) return null;
      const shelf = this.#openingShelf(this.#turn + offer.skipped, offer.skipped);
      return Object.freeze({
        carry: Math.floor(this.#carry / 2),
        extras: Object.freeze(shelf.slice(RULES.shopSize).map(item=>Object.freeze({
          ...item, cost:this.#cost(item,this.#round+1,this.#owned.length),
        }))),
      });
    }

    submitEarly() {
      const offer = this.#early;
      if (!offer) return false;
      const { skipped } = offer;
      // Keep the promised items even if the reward removes equipment before opening.
      this.#bookedShelf = this.#openingShelf(this.#turn + skipped, skipped);
      // Finish the calendar without manufacturing batches, growth or extra draws.
      this.#turn += skipped - 1;
      this.#carry = Math.floor(this.#carry / 2);
      const last = this.#history.at(-1);
      this.#history[this.#history.length - 1] = Object.freeze({ ...last, skipped,
        nextCarry: this.#carry, closingPurchases: Object.freeze(this.#purchases.slice()) });
      this.#closeStage(skipped);
      return true;
    }

    #closeStage(skipped = 0) {
      this.#focus = null;
      const goal = stageGoal(this.#round);
      const missing = Math.max(0, goal - this.#submittable);
      this.#checkpoint = Object.freeze({ goal, missing, ...(skipped ? { skipped } : {}) });
      if (missing) this.#phase = "failed";
      else {
        this.#cash -= goal;
        if (this.#round === RULES.finalRound) this.#phase = "complete";
        else this.#offerAugments("reward");
      }
    }

    advance() {
      if (this.#phase !== "review") return false;
      if (this.#turn % RULES.roundLength === 0) {
        this.#closeStage();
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

  return Object.freeze({ ...catalog, OreSortingRun, stageGoal, slotPrice });
})();
if (typeof module === "object") module.exports = OreSorting;
