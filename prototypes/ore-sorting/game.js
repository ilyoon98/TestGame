"use strict";

const OreSorting = (() => {
  const RULES = Object.freeze({
    startingCash: 60,
    oreCount: 10,
    lastTurn: 8,
    goals: Object.freeze({ 4: 235, 8: 455 }),
    commonPrice: 3,
    improvedCommonPrice: 5,
    batchMark: 8,
    shopSize: 5,
    shopRerollBase: 5,
    shopRerollStep: 5,
    rareChance: .15,
    refeedLimit: 999,
  });

  const MINERALS = Object.freeze([
    Object.freeze({ id: "amethyst", name: "자수정", color: "#8b53bf" }),
    Object.freeze({ id: "malachite", name: "공작석", color: "#258667" }),
    Object.freeze({ id: "pyrite", name: "황철석", color: "#ba8130" }),
    Object.freeze({ id: "calcite", name: "방해석", color: "#92b1af" }),
  ]);
  const mineralById = Object.fromEntries(MINERALS.map(mineral => [mineral.id, mineral]));
  const COMPANION_BY_MINERAL = Object.freeze({
    amethyst: "twin-crusher", malachite: "recovery", pyrite: "pyrite-scale", calcite: "calcite-polisher",
  });
  const AUGMENTS = Object.freeze([
    Object.freeze({
      id: "amethyst", mineral: "amethyst", art: "augment-amethyst", name: "결정의 재투입",
      effect: "자수정 3연속 판매마다 자수정 원석 1개 재투입.",
      upgrade: "홀수 턴 첫 자수정 파쇄 +1. 쌍결정 분쇄기 장착 시 매 턴.",
      refeed: 1,
    }),
    Object.freeze({
      id: "malachite", mineral: "malachite", art: "augment-malachite", name: "부산물 회수", effect: "홀수 턴에 공용 배출 4개마다 공작석 +1.",
      upgrade: "부산물 회수기를 달면 매 턴, 공용 배출 2개마다 작동합니다.",
    }),
    Object.freeze({ id: "pyrite", mineral: "pyrite", art: "pyrite-bin", name: "황철석 선금", effect: "매 가동 첫 황철석 판매 +6원." }),
    Object.freeze({ id: "calcite", mineral: "calcite", art: "calcite-bin", name: "방해석 선별 계약", effect: "방해석을 3개씩 팔 때마다 +9원." }),
    Object.freeze({ id: "opening-discount", mineral: "calcite", art: "coin", name: "창업 지원", effect: "첫 설비 구매가 12원 할인.", discount: 12 }),
    Object.freeze({ id: "opening-common", mineral: "pyrite", art: "scrap-value", name: "초기 공용 계약", effect: "첫 두 턴 동안 공용 배출가 개당 +1원." }),
  ]);
  const binId = mineral => mineral + "-bin";
  const BUILDUP_AUGMENTS = Object.freeze([
    { id: "build-reserve", name: "연계 설비 예약", art: "coin", effect: "즉시 15원을 받습니다.", reserve: true },
    { id: "build-discount", name: "설비 구매 지원", art: "coin", effect: "다음 설비 구매에 14원을 할인합니다.", discount: 14 },
    { id: "build-scrap", name: "공용 배출 수당", art: "scrap-press", effect: "4턴까지 공용 배출가가 개당 2원 올라갑니다.", commonBonus: 2 },
    { id: "build-cash", name: "운영 선금", art: "coin", effect: "즉시 16원을 받습니다.", cash: 16 },
    { id: "build-mixed", name: "혼합 납품 장려", art: "mixed-counter",
      effect: "4턴까지 가동에서 서로 다른 광물 3종을 팔면 +10원.", mixedBonus: 10 },
  ].map(Object.freeze));
  const LATE_AUGMENTS = Object.freeze([
    { id: "late-dedicated", name: "전용 납품 수당", art: "coin",
      effect: "남은 턴에 전용 통 판매 개당 +2원.", dedicatedBonus: 2 },
    { id: "late-scrap", name: "부산물 매입 계약", art: "scrap-press",
      effect: "남은 턴에 공용 배출 개당 +2원.", commonBonus: 2 },
    { id: "late-discount", name: "추가 설비 지원", art: "coin",
      effect: "다음 설비 구매 −18원.", discount: 18 },
    { id: "late-cash", name: "마감 운영비", art: "coin", effect: "즉시 +22원.", cash: 22 },
    { id: "late-mixed", name: "혼합 납품 수당", art: "mixed-counter",
      effect: "가동마다 서로 다른 광물 3종을 팔면 +12원.", mixedBonus: 12 },
    { id: "late-batch", name: "묶음 납품 수당", art: "scrap-value",
      effect: "가동 중 전용 통 하나에 5개씩 팔 때마다 +12원.", batchBonus: 12 },
  ].map(Object.freeze));
  const AUGMENT_POOLS = Object.freeze({ opening: AUGMENTS, buildup: BUILDUP_AUGMENTS, late: LATE_AUGMENTS });
  const ROUND_REWARDS = Object.freeze([
    ...MINERALS.flatMap(({ id, name }) => [
      { id: id + "-contract", kind: "link", mineral: id, art: id + "-vein", name: name + " 우대 계약",
        effect: name + " 전용 통 판매 개당 +2원.", premium: 2 },
      id === "amethyst"
        ? { id: "amethyst-refeed", kind: "link", mineral: id, art: "augment-amethyst", name: "자수정 증폭 재투입",
          effect: "자수정 3연속 판매마다 원석 2개를 재투입합니다.",
          upgrade: "쌍결정 분쇄기가 재투입 원석 2개를 자수정 3개로 가공합니다.", refeed: 2, rare: true }
        : { id: id + "-strike", kind: "link", mineral: id, art: id + "-bin", name: name + " 대량 납품",
          effect: name + " 전용 통에 납품할 때 개당 +6원.", premium: 6, rare: true },
      { id: id + "-grant", kind: "pivot", mineral: id, art: id + "-bin", name: name + " 전용 통 지원",
        effect: name + " 전용 통을 바로 설치합니다.", grant: binId(id) },
    ]),
    { id: "cash-grant", kind: "steady", name: "운영 지원금", art: "coin", effect: "즉시 30원을 받습니다.", cash: 30 },
    { id: "common-contract", kind: "steady", name: "공용 추가 계약", art: "scrap-value", effect: "남은 턴의 공용 배출가 개당 +2원.", commonBonus: 2 },
    { id: "rent-relief", kind: "steady", name: "마감 지원", art: "coin", effect: "최종 목표 금액이 35원 줄어듭니다.", goalRelief: 35 },
    { id: "mixed-contract", kind: "pivot", name: "혼합 납품", art: "recovery", effect: "가동마다 서로 다른 세 광물을 납품하면 +16원.", mixedBonus: 16 },
    { id: "supply-contract", kind: "pivot", name: "광맥 지원", art: "amethyst-vein", effect: "장착하지 않은 광맥 계약 하나를 받습니다.", freeVein: true },
  ].map(Object.freeze));
  const EQUIPMENT = Object.freeze([
    ...MINERALS.map(mineral => ({
      id: mineral.id + "-vein", name: mineral.name + " 광맥 계약", cost: 38, mineral: mineral.id,
      type: "공급", effect: mineral.name + "의 공급 비중을 기본 2에서 4로 늘립니다.",
    })),
    { id: "pyrite-scale", name: "황철석 검정기", cost: 32, mineral: "pyrite", type: "판매",
      effect: "황철석 전용 통 판매 개당 +2원." },
    { id: "calcite-polisher", name: "방해석 광택기", cost: 32, mineral: "calcite", type: "판매",
      effect: "방해석 전용 통 판매 개당 +2원." },
    { id: "scrap-press", name: "부산물 압축기", cost: 30, type: "공용",
      effect: "공용 배출 매각가 개당 +1원." },
    { id: "mixed-counter", name: "혼합 검수기", cost: 35, type: "혼합",
      effect: "가동마다 처음 팔리는 광물 종류마다 +2원." },
    { id: "twin-crusher", name: "쌍결정 분쇄기", cost: 42, mineral: "amethyst", type: "파쇄",
      effect: "재투입분을 포함한 자수정 원석 2개마다 자수정 +1개. 첫 파쇄 보너스가 매 턴 켜집니다." },
    { id: "recovery", name: "부산물 회수기", cost: 40, mineral: "malachite", type: "회수",
      effect: "공용 배출 3개마다 공작석 +1개. 부산물 회수 증강과 함께라면 매 턴 2개마다 작동합니다." },
    { id: "scrap-value", name: "배출구 계수기", cost: 34, type: "공용",
      effect: "공용 배출구 매각가를 개당 3원에서 5원으로 올립니다." },
    ...MINERALS.map(mineral => ({
      id: binId(mineral.id), name: mineral.name + " 전용 통", cost: 36, mineral: mineral.id,
      type: "전용 통", effect: "같은 광물을 모아 순서대로 5원, 7원, 9원부터 팔아요.",
    })),
  ].map(Object.freeze));
  const equipmentById = new Map(EQUIPMENT.map(item => [item.id, item]));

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

  function turnStreams(seed) {
    const shopRandom = randomFrom(Math.imul(seed, 0x9e3779b1));
    const oreRandom = randomFrom(Math.imul(seed ^ 0x5be0cd19, 0x85ebca6b));
    return Array.from({ length: RULES.lastTurn }, () => {
      const stock = shuffle(EQUIPMENT, shopRandom);
      return { stock, rolls: Array.from({ length: RULES.oreCount }, oreRandom) };
    });
  }

  function oreFrom(roll, weights) {
    let position = roll * weights.reduce((a, b) => a + b, 0);
    for (const [index, weight] of weights.entries()) {
      if (position < weight) return MINERALS[index].id;
      position -= weight;
    }
    return MINERALS.at(-1).id;
  }

  function augmentIsActive(augment, turn, owned) {
    if (augment.id === "opening-common") return turn <= 2;
    if (augment.id !== "amethyst" && augment.id !== "malachite") return true;
    const companion = augment.id === "amethyst" ? "twin-crusher" : "recovery";
    return turn % 2 === 1 || owned.has(companion);
  }

  function mineralFit(mineral, owned) {
    let fit = owned.has(binId(mineral)) ? 2 : 0;
    for (const id of owned) {
      if (id !== binId(mineral) && equipmentById.get(id).mineral === mineral) fit++;
    }
    return fit;
  }

  function processBatch(rolls, owned, { augment, buildup, reward, late, turn }) {
    const events = [];
    const rawCounts = Object.fromEntries(MINERALS.map(mineral => [mineral.id, 0]));
    const bins = Object.fromEntries(MINERALS.map(mineral => [mineral.id, { count: 0, revenue: 0 }]));
    const common = { count: 0, revenue: 0 };
    const active = augmentIsActive(augment, turn, owned);
    const hasRecovery = owned.has("recovery");
    const enhancedRecovery = augment.id === "malachite" && active;
    const recoveryInterval = enhancedRecovery ? (hasRecovery ? 2 : 4) : (hasRecovery ? 3 : Infinity);
    const commonPrice = (owned.has("scrap-value") ? RULES.improvedCommonPrice : RULES.commonPrice)
      + Number(owned.has("scrap-press")) + (reward?.commonBonus ?? 0)
      + (turn <= 4 ? buildup?.commonBonus ?? 0 : 0)
      + (late?.commonBonus ?? 0)
      + Number(augment.id === "opening-common" && active);
    const soldKinds = new Set();
    const returned = [];
    const refeed = reward?.refeed ?? augment.refeed ?? 0;
    const twin = owned.has("twin-crusher");
    let revenue = 0;
    let activations = 0;
    let broken = 0;
    let streak = 0;
    let previous = null;
    let capped = false;

    function sell(mineral, source) {
      if (capped) return false;
      const dedicated = owned.has(binId(mineral));
      const bin = dedicated ? bins[mineral] : common;
      bin.count++;
      let price = dedicated ? 5 + 2 * (bin.count - 1) : commonPrice;
      if (dedicated) {
        price += late?.dedicatedBonus ?? 0;
        if (bin.count % 5 === 0) price += late?.batchBonus ?? 0;
        if (reward?.mineral === mineral) price += reward.premium ?? 0;
        if (mineral === "pyrite" && owned.has("pyrite-scale")) price += 2;
        if (mineral === "calcite" && owned.has("calcite-polisher")) price += 2;
        if (augment.id === "pyrite" && mineral === "pyrite" && bin.count === 1) price += 6;
        if (augment.id === "calcite" && mineral === "calcite" && bin.count % 3 === 0) price += 9;
      }
      if (!soldKinds.has(mineral)) {
        soldKinds.add(mineral);
        if (owned.has("mixed-counter")) price += 2;
        if (soldKinds.size === 3) {
          price += (reward?.mixedBonus ?? 0) + (turn <= 4 ? buildup?.mixedBonus ?? 0 : 0) + (late?.mixedBonus ?? 0);
        }
      }
      bin.revenue += price;
      revenue += price;
      streak = !dedicated ? 0 : previous === mineral ? streak + 1 : 1;
      previous = dedicated ? mineral : null;
      capped = refeed > 0 && previous === "amethyst" && streak === RULES.refeedLimit;
      const extra = !capped && refeed && previous === "amethyst" && streak % 3 === 0 ? refeed : 0;
      for (let i = 0; i < extra; i++) returned.push(events.length);
      if (extra) activations++;
      events.push(Object.freeze({
        type: "sale", mineral, destination: dedicated ? mineral : "common",
        count: bin.count, price, bucketRevenue: bin.revenue, totalRevenue: revenue, source, streak, returned: extra,
      }));
      return !dedicated;
    }

    function deliver(mineral, source) {
      const fellThrough = sell(mineral, source);
      if (fellThrough && common.count % recoveryInterval === 0) {
        const effect = enhancedRecovery ? "증강 · 부산물 회수" : "부산물 회수기";
        if (enhancedRecovery) activations++;
        sell("malachite", effect);
      }
    }

    function crack(mineral, returnSource = null) {
      rawCounts[mineral]++;
      events.push(Object.freeze({ type: "crack", mineral, index: ++broken, returnSource }));
      deliver(mineral, "원석");
      if (mineral !== "amethyst" || capped) return;
      if (augment.id === "amethyst" && active && rawCounts.amethyst === 1) {
        activations++;
        deliver(mineral, "증강 · 결정의 첫 파쇄");
      }
      if (twin && rawCounts.amethyst % 2 === 0) {
        deliver(mineral, "쌍결정 분쇄기");
      }
    }

    const weights = MINERALS.map(mineral => owned.has(mineral.id + "-vein") ? 4 : 2);
    for (const roll of rolls) crack(oreFrom(roll, weights));
    let recycled = 0;
    while (!capped && recycled < returned.length) crack("amethyst", returned[recycled++]);

    const largestBatch = Math.max(...Object.values(bins).map(bin => bin.count));
    return Object.freeze({
      turn, revenue, activations, active, largestBatch, recycled, capped, rawCounts: Object.freeze(rawCounts),
      events: Object.freeze(events), common: Object.freeze(common),
      bins: Object.freeze(Object.fromEntries(Object.entries(bins).map(([id, bin]) => [id, Object.freeze(bin)]))),
    });
  }

  class OreSortingRun {
    #seed;
    #streams;
    #rerollRandom;
    #rewardRandom;
    #phase = "opening";
    #turn = 1;
    #cash = RULES.startingCash;
    #owned = new Set();
    #augment = null;
    #buildup = null;
    #reward = null;
    #late = null;
    #picks = AUGMENTS.slice(0, 3);
    #seenPicks = new Set(this.#picks.map(pick => pick.id));
    #rerolledPicks = new Set();
    #discount = 0;
    #offers = [];
    #purchases = [];
    #rerolls = 0;
    #pending = null;
    #history = [];
    #checkpoint = null;

    constructor(seed) {
      this.#seed = Number(seed) >>> 0;
      this.#streams = turnStreams(this.#seed);
      this.#rerollRandom = randomFrom(Math.imul(this.#seed ^ 0xbec65da9, 0x85ebca6b));
      this.#rewardRandom = randomFrom(Math.imul(this.#seed ^ 0x7f4a7c15, 0x9e3779b1));
    }

    #goal(turn) {
      return RULES.goals[turn] - (turn === RULES.lastTurn ? this.#reward?.goalRelief ?? 0 : 0);
    }

    #shopAvailable() { return this.#phase === "ready"; }

    #restockCandidates() {
      return EQUIPMENT.filter(item => !this.#owned.has(item.id) && !this.#offers.includes(item));
    }

    #shopRerollCost() { return RULES.shopRerollBase + this.#rerolls * RULES.shopRerollStep; }

    snapshot() {
      const deadline = this.#turn <= 4 ? 4 : 8;
      return Object.freeze({
        seed: this.#seed, phase: this.#phase, turn: this.#turn, cash: this.#cash,
        round: Math.ceil(this.#turn / 4), goal: this.#goal(deadline), deadline,
        augment: this.#augment, buildup: this.#buildup, reward: this.#reward, late: this.#late,
        augmentActive: this.#augment ? augmentIsActive(this.#augment, this.#turn, this.#owned) : false,
        owned: Object.freeze([...this.#owned].map(id => equipmentById.get(id))),
        offers: Object.freeze(this.#offers.map(item => Object.freeze({
          ...item, sold: this.#owned.has(item.id),
          cost: this.#owned.has(item.id) ? item.cost : Math.max(0, item.cost - this.#discount),
        }))),
        bought: this.#purchases.at(-1) ?? null, shopRerollCost: this.#shopRerollCost(),
        canRerollShop: this.#shopAvailable() && this.#restockCandidates().length > 0 && this.#cash >= this.#shopRerollCost(),
        picks: Object.freeze(this.#picks.map((pick, index) => {
          const reserved = pick.reserve ? this.#reservedEquipment() : null;
          return Object.freeze({
            ...pick,
            ...(reserved ? { art: reserved.id, effect: "이번 상점 예약 · " + reserved.name } : {}),
            canReroll: !this.#rerolledPicks.has(index) && this.#pickAlternatives(pick).length > 0,
          });
        })),
        history: Object.freeze(this.#history.slice()), checkpoint: this.#checkpoint,
      });
    }

    #pickAlternatives(current) {
      const pool = AUGMENT_POOLS[this.#phase] ?? ROUND_REWARDS.filter(item =>
        item.kind === current.kind && !!item.rare === !!current.rare
        && (!item.grant || !this.#owned.has(item.grant)));
      return pool.filter(item => !this.#seenPicks.has(item.id));
    }

    #drawPick(pool) {
      if (pool[0].kind === "link") {
        const matches = pool.map(item => ({ item, fit: mineralFit(item.mineral, this.#owned) }));
        const best = Math.max(...matches.map(match => match.fit));
        pool = matches.filter(match => match.fit === best).map(match => match.item);
      }
      return pool[Math.floor(this.#rewardRandom() * pool.length)];
    }

    rerollAugment(index) {
      if (!Number.isInteger(index)) return false;
      const current = this.#picks[index];
      if (!current || this.#rerolledPicks.has(index)) return false;
      const pool = this.#pickAlternatives(current);
      if (!pool.length) return false;
      const replaced = this.#drawPick(pool);
      this.#seenPicks.add(replaced.id);
      this.#picks[index] = replaced;
      this.#rerolledPicks.add(index);
      return true;
    }

    chooseAugment(id) {
      const pick = this.#picks.find(option => option.id === id);
      if (!pick) return false;
      this.#discount += pick.discount ?? 0;
      this.#cash += pick.cash ?? 0;
      if (this.#phase === "opening") {
        this.#augment = pick;
        this.#owned.add(binId(pick.mineral));
      } else if (this.#phase === "buildup") {
        this.#buildup = pick;
      } else if (this.#phase === "late") {
        this.#late = pick;
      } else {
        this.#reward = pick;
        if (pick.grant) this.#owned.add(pick.grant);
        if (pick.freeVein) {
          const vein = this.#streams[this.#turn].stock.find(item => item.type === "공급" && !this.#owned.has(item.id));
          if (vein) this.#owned.add(vein.id);
          else this.#cash += 25;
        }
        this.#turn++;
      }
      this.#picks = [];
      this.#beginTurn();
      if (pick.reserve) this.#reserveBuildup();
      return true;
    }

    #offerAugments(phase, picks) {
      this.#picks = picks;
      this.#seenPicks = new Set(picks.map(pick => pick.id));
      this.#rerolledPicks.clear();
      this.#phase = phase;
    }

    #reservedEquipment() {
      const mineral = this.#augment.mineral;
      const id = [COMPANION_BY_MINERAL[mineral], mineral + "-vein"].find(item => !this.#owned.has(item));
      return equipmentById.get(id);
    }

    #reserveBuildup() {
      const needed = this.#reservedEquipment();
      if (!needed) this.#cash += 15;
      else if (!this.#offers.includes(needed)) this.#offers[this.#offers.length - 1] = needed;
    }

    #beginTurn() {
      this.#purchases = [];
      this.#rerolls = 0;
      this.#offers = this.#streams[this.#turn - 1].stock
        .filter(item => !this.#owned.has(item.id)).slice(0, RULES.shopSize);
      this.#phase = "ready";
    }

    buy(id) {
      if (!this.#shopAvailable() || this.#owned.has(id)) return false;
      const item = this.#offers.find(offer => offer.id === id);
      if (!item) return false;
      const cost = Math.max(0, item.cost - this.#discount);
      if (this.#cash < cost) return false;
      this.#cash -= cost;
      this.#discount = 0;
      this.#owned.add(item.id);
      this.#purchases.push(item);
      return true;
    }

    rerollShop() {
      if (!this.#shopAvailable()) return false;
      const changed = this.#restockCandidates();
      const cost = this.#shopRerollCost();
      if (!changed.length || this.#cash < cost) return false;
      const retained = this.#offers.filter(item => !this.#owned.has(item.id));
      this.#offers = [...shuffle(changed, this.#rerollRandom), ...shuffle(retained, this.#rerollRandom)].slice(0, RULES.shopSize);
      this.#cash -= cost;
      this.#rerolls++;
      return true;
    }

    startSorting() {
      if (this.#phase !== "ready") return null;
      this.#pending = processBatch(this.#streams[this.#turn - 1].rolls, this.#owned, {
        augment: this.#augment, buildup: this.#buildup, reward: this.#reward, late: this.#late, turn: this.#turn,
      });
      this.#phase = "sorting";
      return this.#pending.events;
    }

    settle() {
      if (this.#phase !== "sorting") return null;
      const batch = Object.freeze({ ...this.#pending, purchases: Object.freeze(this.#purchases.slice()) });
      this.#cash += batch.revenue;
      this.#history.push(batch);
      this.#pending = null;
      this.#phase = "review";
      return batch;
    }

    advance() {
      if (this.#phase !== "review") return false;
      if (RULES.goals[this.#turn]) {
        const goal = this.#goal(this.#turn);
        const missing = Math.max(0, goal - this.#cash);
        this.#checkpoint = Object.freeze({ goal, missing });
        if (missing > 0) {
          this.#phase = "failed";
          return true;
        }
        if (this.#turn === RULES.lastTurn) this.#cash -= goal;
      }
      if (this.#turn === RULES.lastTurn) {
        this.#phase = "complete";
        return true;
      }
      if (this.#turn === 1) {
        this.#turn++;
        this.#offerAugments("buildup", BUILDUP_AUGMENTS.slice(0, 3));
        return true;
      }
      if (this.#turn === 4) {
        const rare = this.#rewardRandom() < RULES.rareChance;
        const picks = ["link", "steady", "pivot"].map(kind => this.#drawPick(ROUND_REWARDS.filter(item =>
          item.kind === kind && !!item.rare === (kind === "link" && rare)
          && (!item.grant || !this.#owned.has(item.grant)))));
        this.#offerAugments("reward", picks);
        return true;
      }
      this.#turn++;
      if (this.#turn === 6) this.#offerAugments("late", LATE_AUGMENTS.slice(0, 3));
      else this.#beginTurn();
      return true;
    }
  }

  return Object.freeze({ OreSortingRun, RULES, MINERALS, AUGMENTS, mineralById: Object.freeze(mineralById) });
})();

if (typeof module === "object") module.exports = OreSorting;
