"use strict";

const OreBatch = (() => {
  const { MINERALS, RULES, PROCESSES, processBand } = typeof module === "object" ? require("./catalog") : OreCatalog;
  const settlementModes = Object.values(PROCESSES).filter(mode => !mode.copiesRaw);
  function deliveryTrigger(id, count, mods) {
    const cycle = id === "calcite" && mods.factory ? (count - 1) % 10 + 1 : count;
    if (id === "malachite" && count === 3) return "greenhouse";
    if (cycle === 4) return "press";
    if (id === "calcite" && cycle === 5) return "polish";
    if (cycle === 6) return "mass";
    if (id === "calcite" && cycle === 7) return "white";
    return null;
  }

  function profile(items, training = {}, turn = 1) {
    const mods = Object.create(null);
    const sources = Object.create(null);
    for (const item of items) {
      for (const [key, value] of Object.entries(item.mods)) {
        mods[key] = (mods[key] ?? 0) + value;
        (sources[key] ??= []).push(item);
      }
    }
    const earlyPyrite = turn <= RULES.roundLength * RULES.pyriteBonusRounds;
    if (earlyPyrite && mods.earlyAppraisal) mods.appraisal = mods.earlyAppraisal;
    const weights = MINERALS.map(m => m.weight * 2 ** (mods[m.id + "Weight"] || 0));
    const total = weights.reduce((a, b) => a + b);
    const minerals = MINERALS.map((m, i) => {
      const premium = earlyPyrite && m.id === "pyrite" ? RULES.pyritePremium : 0;
      const price = m.price + premium + (mods.price || 0) + (mods[m.id + "Price"] || 0) + (training[m.id] || 0);
      return Object.freeze({ ...m, weight: weights[i], chance: weights[i] / total, premium,
        base: price * (mods.royal ? 3 : 1) });
    });
    const refeed = mods.refeed && !mods.facet ? Object.freeze({
      guaranteed: RULES.guaranteedRefeeds + (mods.guaranteed || 0),
      chance: mods.perfect ? 1 : Math.min(1, RULES.refeedChance + (mods.purity || 0)),
    }) : null;
    return { minerals: Object.freeze(minerals), mods, sources, refeed, threshold: mods.early ? 8 : 10 };
  }

  function draw(roll, minerals) {
    for (const mineral of minerals) {
      roll -= mineral.chance;
      if (roll < 0) return mineral.id;
    }
    return minerals.at(-1).id;
  }

  function multiplier(count, { mods, threshold }, previous, carried) {
    if (count < threshold) return RULES.multipliers[count];
    if (count <= 10) return 50;
    return previous + ((carried ? mods.carryLimit : mods.limit) || 0);
  }

  function quantity(count, mods) {
    return count + (mods.overflow ? 2 * Math.max(0, count - 10) : 0);
  }
  const lots = (count, size) => Math.floor(Math.min(count, 10) / size);
  const jackpotScale = (count, mods) => mods.double ? 2 ** Math.min(3, Math.floor(count / 10)) : 1;
  function quote(mineral, count, factor, mods) {
    const price = mineral.base + lots(count, 2) * (mods.pair || 0) + lots(count, 3) * (mods.counter || 0);
    const units = quantity(count, mods);
    const scale = jackpotScale(count, mods);
    return Object.freeze({ count, price, multiplier: factor * scale, revenue: Math.floor(units * price * factor * scale) });
  }

  // Each delivery pays only the difference between the old and new batch valuations.
  function processBatch(ores, items, turn, random, context = {}) {
    const setup = profile(items, context.training, turn);
    const { minerals, mods, sources, threshold, refeed } = setup;
    const events = [];
    const returns = [];
    const impurities = refeed && minerals.filter(m => m.id !== "amethyst");
    const impurityWeight = impurities?.reduce((sum, m) => sum + m.chance, 0);
    let refeedCount = 0;
    function enqueueCrystal(item) {
      const chance = ++refeedCount <= refeed.guaranteed ? 1 : refeed.chance;
      // One roll per non-guaranteed crystal. Split the remainder by the other veins' weights.
      const roll = chance === 1 ? 0 : random();
      const id = roll < chance ? "amethyst" : draw((roll - chance) / (1 - chance) * impurityWeight, impurities);
      returns.push({ id, source: events.length, item, chance });
    }
    const bins = Object.fromEntries(minerals.map(m => [m.id, quote(m, 0, 1, mods)]));
    // Count actual deliveries, never queued returns, repriced bins or multiplier triggers.
    const sourcesByBin = Object.fromEntries(minerals.map(m => [m.id, new Map()]));
    const rawCounts = Object.fromEntries(minerals.map(m => [m.id, 0]));
    // Keep each bin's own quantity factor separate from shared and settlement multipliers.
    const factors = { ...rawCounts };
    let highestFactor = 0;
    const initial = { ...rawCounts };
    for (const id of ores) initial[id]++;
    const firstGold = ores.indexOf("pyrite");
    const ranked = minerals.filter(m => initial[m.id]).sort((a, b) => b.price - a.price);
    const extreme = fn => ranked.find(m => initial[m.id] === fn(...ranked.map(x => initial[x.id]))).id;
    let revenue = 0, activations = 0, broken = 0, recycled = 0, largestBatch = 0, jackpots = 0;
    let previous = null, capped = false;
    let trained = null, reservation = null;
    const partners = [];
    const reservedCopies = { ...rawCounts };
    const grower = sources.carry?.reduce((a, b) => a.mods.carry > b.mods.carry ? a : b);

    function deliver(id, origin = null) {
      if (capped) return;
      const count = bins[id].count + 1;
      const bySource = sourcesByBin[id];
      const sourceId = origin?.id ?? null;
      const supplied = (bySource.get(sourceId) ?? 0) + 1;
      bySource.set(sourceId, supplied);
      largestBatch = Math.max(largestBatch, count);
      factors[id] = multiplier(count, setup, factors[id], origin === grower);
      highestFactor = Math.max(highestFactor, factors[id]);
      const jackpot = count === threshold;
      const cycle = id === "calcite" && mods.factory ? (count - 1) % 10 + 1 : count;
      if (jackpot) jackpots++;
      if (broken <= (context.reserved || 0) && !origin) reservedCopies[id]++;
      const reserve = mods.shift && !reservation && count - reservedCopies[id] === threshold;
      if (reserve) reservation = id;
      const train = mods.artisan && !trained && count === 6;
      if (train) trained = id;
      if (mods.joint && count === 6 && partners.length < 2) partners.push(id);
      const paired = partners.length === 2 && partners.includes(id);
      const before = revenue;
      const updated = {};
      for (const mineral of minerals) {
        const current = mineral.id === id;
        const prev = bins[mineral.id];
        if (!current && ((!mods.share && !(paired && count === 6)) || !prev.count)) continue;
        const size = current ? count : prev.count;
        const factor = mods.share ? highestFactor : factors[mineral.id];
        const joint = partners.length === 2 && partners.includes(mineral.id);
        const next = quote(mineral, size, joint ? Math.max(50, factor) : factor, mods);
        if (!current && next.revenue === prev.revenue) continue;
        revenue += next.revenue - prev.revenue;
        bins[mineral.id] = updated[mineral.id] = next;
      }
      capped = count >= RULES.refeedLimit;
      const triggers = origin ? [origin] : [];
      const mark = key => triggers.push(...(sources[key] || []));
      if (cycle === 1 && count > 1) mark("factory");
      if (paired && count === 6) mark("joint");
      if (train) mark("artisan");
      if (reserve) mark("shift");
      const start = returns.length;
      function enqueue(mineral, key) {
        returns.push({ id: mineral, source: events.length, item: sources[key][0] });
      }
      if (!capped) {
        if (id === "amethyst" && count % 3 === 0 && refeed && (broken <= ores.length || mods.resonance)) {
          if (broken > ores.length) mark("resonance");
          const strongest = sources.refeed.reduce((a, b) => a.mods.refeed > b.mods.refeed ? a : b);
          triggers.push(strongest);
          for (let i = 0; i < strongest.mods.refeed; i++) enqueueCrystal(strongest);
        }
        if (jackpot && mods.bonus) {
          mark("bonus");
          for (let i = 0; i < mods.bonus; i++) enqueue(draw(random(), minerals), "bonus");
        }
        if (broken === 1 && !origin && mods.replay) enqueue(id, "replay");
        if (broken === ores.length && !origin) {
          if (mods.resort) {
            for (const m of ranked) if (initial[m.id] === 1) enqueue(draw(random(), minerals), "resort");
          }
          for (const [key, n] of [["recover", 1], ["echo", 3], ["rewind", 5]]) {
            if (mods[key]) for (const mineral of ores.slice(-n)) enqueue(mineral, key);
          }
        }
      }
      if (jackpot && mods.early) mark("early");
      if (count > 10) { mark("overflow"); mark("limit"); }
      if (count % 10 === 0) mark("double");
      if (mods.share && Object.keys(updated).length > 1) mark("share");
      if (count % 2 === 0) mark("pair");
      if (count % 3 === 0) mark("counter");
      activations += triggers.filter(item => item.tier).length;
      events.push(Object.freeze({
        type: "sale", mineral: id, destination: id, count, multiplier: bins[id].multiplier,
        price: revenue - before, bucketRevenue: bins[id].revenue, totalRevenue: revenue,
        updated: Object.freeze(updated), jackpot, capped, returned: returns.length - start,
        source: origin?.name ?? "원석", sourceId, supplied, fromCarry: broken === 0,
        effects: Object.freeze(triggers.map(item => item.id)),
      }));
      if (cycle === 1) {
        copies(id, id + "Copy");
        copies(id, "prism");
        if (id === "pyrite") copies(id, "gold");
        if (id === "malachite") copies(id, "green");
      }
      const trigger = deliveryTrigger(id, count, mods);
      if (trigger) copies(id, trigger);
      if (id === "calcite" && count % 10 === 0) copies("pyrite", "exchange");
      if (jackpot && mods.reaction) {
        for (const m of minerals) if (m.id !== id) copies(m.id, "reaction");
      }
    }

    function copies(id, key) {
      for (const item of sources[key] ?? []) {
        const powered = item.id === context.motor && key === item.motorKey && mods.motor;
        const expanded = mods.expansion && id === "calcite" && !item.tier &&
          (key === "calciteCopy" || key === "press" || key === "polish");
        for (let i = 0; i < item.mods[key] && !capped; i++) {
          deliver(id, item);
          if (powered) deliver(id, sources.motor[0]);
          if (expanded) {
            deliver(id, sources.expansion[0]);
            if (powered) deliver(id, sources.expansion[0]);
          }
        }
      }
    }
    function crack(id, entry) {
      let roulette = null;
      if (mods.roulette && !entry && !rawCounts.pyrite) {
        const misses = broken + Number(id !== "pyrite");
        roulette = misses === ores.length ? 0 : 2 ** misses;
      }
      rawCounts[id]++;
      broken++;
      events.push(Object.freeze({ type: "crack", mineral: id, index: broken, roulette,
        returnSource: entry?.source ?? null, refeedChance: entry?.chance }));
      deliver(id, entry?.item);
      if (entry?.chance !== undefined && id !== "amethyst") copies(id, "impurity");
      copies(id, "parallel");
      if (previous === id) copies(id, "chain");
      previous = id;
      if (id === "amethyst") {
        if (rawCounts[id] % 2 === 0) copies(id, "twin");
        if (rawCounts[id] % 3 === 0) copies(id, "crystal");
      }
      if (id === "malachite") copies(id, "harvest");
      if (id === "pyrite") {
        copies(id, "rush");
        if (!entry && mods.casting && rawCounts.pyrite === sources.casting[0].bands[0].at) copies(id, "casting");
      }
      if (broken === 1) {
        copies(id, "first");
        for (let i = 0; i < Math.min(3, context.empty || 0); i++) copies(id, "vacancy");
      }
      if (broken === ores.length) {
        copies(id, "last");
        for (let i = 0; i < Math.min(3, context.paidRolls || 0); i++) copies(id, "clearance");
        if (initial.amethyst && initial.pyrite) {
          copies("amethyst", "drill");
          copies("pyrite", "drill");
        }
        if (mods.twins) for (const m of ranked) if (initial[m.id] === 2) copies(m.id, "twins");
        if (mods.least) copies(extreme(Math.min), "least");
        if (mods.most) copies(extreme(Math.max), "most");
      }
    }
    // Carry is a delivery, not a new rock. It does not consume a slot or a roll.
    if (grower && context.carry) {
      for (let i = 1; i <= context.carry && !capped; i++) {
        deliver("malachite", grower);
        if (i % 2 === 0) copies("malachite", "overgrowth");
      }
    }
    // A full bin can end the turn on stock alone, before the hopper opens.
    if (!capped) for (const id of ores) crack(id);
    while (!capped && recycled < returns.length) {
      const entry = returns[recycled++];
      crack(entry.id, entry);
    }
    function subtotal(mineral) {
      const id = mineral.id;
      const bin = bins[id];
      const {count} = bin;
      const priceSteps = [], factorSteps = [];
      const step = (list, sourceId, op, value) => list.push(Object.freeze({sourceId,op,value}));
      const priceStart = mineral.price + mineral.premium;
      const factorStart = count ? RULES.multipliers[Math.min(count,10)] : 1;
      // Keep only effective steps, once per bin. No per-delivery log is retained.
      for (const key of ["price", id+"Price"]) {
        for (const source of sources[key] ?? []) step(priceSteps, source.id, "+", source.mods[key]);
      }
      if (context.training?.[id]) step(priceSteps, "artisan", "+", context.training[id]);
      if (mods.royal) step(priceSteps, "royal", "×", 3);
      for (const [key,size] of [["pair",2],["counter",3]]) {
        if (mods[key] && lots(count,size)) {
          step(priceSteps, sources[key][0].id, "+", lots(count,size)*mods[key]);
        }
      }
      if (count) {
        const shared = mods.share && highestFactor > factors[id];
        const factor = shared ? highestFactor : factors[id];
        if (partners.length===2 && partners.includes(id) && factor < 50) {
          step(factorSteps, "joint", "→", 50);
        } else if (shared) {
          step(factorSteps, "share", "→", highestFactor);
        } else if (factor !== factorStart) {
          if (count < 10) step(factorSteps, "early", "→", factor);
          else step(factorSteps, "limit", "+", factor - factorStart);
        }
        const scale = jackpotScale(count, mods);
        if (scale > 1) step(factorSteps, "double", "×", scale);
      }
      return Object.freeze({ ...bin, units:quantity(count,mods), priceStart, factorStart,
        priceSteps:Object.freeze(priceSteps), factorSteps:Object.freeze(factorSteps) });
    }

    // Apply each settlement effect once, after all quantities and jackpot counts are final.
    // Store the actual floored amounts before modifiers. Dividing the final
    // total by the last multiplier would lose appraisal and rounding details.
    const subtotals = Object.freeze(Object.fromEntries(minerals.map(m => [m.id, subtotal(m)])));
    const bonuses = [];
    function award(id, key, factor, unitGain = 0) {
      const bin = bins[id];
      if (!bin.count || (factor === 1 && !unitGain)) return;
      const source = sources[key][0];
      const nextPrice = bin.price + unitGain;
      const value = unitGain ? Math.floor(quantity(bin.count, mods) * nextPrice * bin.multiplier) : bin.revenue * factor;
      const price = value - bin.revenue;
      const next = bins[id] = Object.freeze({ ...bin, price:nextPrice, multiplier: bin.multiplier * factor, revenue:value });
      revenue += price;
      if (source.tier) activations++;
      bonuses.push(Object.freeze({ id, sourceId:source.id, factor, unitGain, price }));
      events.push(Object.freeze({ type: "sale", mineral: id, destination: id, count: bin.count,
        multiplier: next.multiplier, price, bucketRevenue: next.revenue, totalRevenue: revenue,
        updated: Object.freeze({ [id]: next }), jackpot:false, capped:false, returned:0, adjustment:true,
        source:source.name, factor, unitGain, effects:Object.freeze([source.id]) }));
    }
    if (mods.appraisal) award("pyrite", "appraisal", 1, (ores.length - initial.pyrite) * mods.appraisal);
    if (mods.roulette && firstGold >= 0) award("pyrite", "roulette", 2 ** firstGold);
    if (mods.scarcity && initial.pyrite === 1) award("pyrite", "scarcity", mods.scarcity);
    if (mods.whiteout && bins.calcite.count >= threshold) {
      const kinds = sourcesByBin.calcite.size - Number(sourcesByBin.calcite.has(null));
      award("calcite", "whiteout", 2 ** Math.min(6, kinds));
    }
    for (const mode of settlementModes) {
      if (!mods[mode.id]) continue;
      const band = processBand(mode, bins[mode.mineral].count);
      if (band?.value) award(mode.mineral, mode.id, band.value);
    }
    for (const {id} of minerals) {
      if (mods.small && bins[id].count <= 3) award(id, "small", 3);
      if (mods.cascade) award(id, "cascade", 2 ** jackpots);
    }
    const stageEnd = turn % RULES.roundLength === 0;
    const nextCarry = grower ? Math.floor(bins.malachite.count * grower.mods.carry / (stageEnd ? 2 : 1)) : 0;
    const contributions = Object.freeze(Object.fromEntries(minerals.map(({id}) =>
      [id, Object.freeze(Array.from(sourcesByBin[id], ([sourceId, supplied]) => Object.freeze({sourceId, supplied})))])));
    return Object.freeze({ turn, revenue, activations, largestBatch, jackpots, recycled, capped, trained, reservation, contributions,
      nextCarry, subtotals, bonuses:Object.freeze(bonuses),
      rawCounts: Object.freeze(rawCounts), bins: Object.freeze(bins), events: Object.freeze(events) });
  }
  return Object.freeze({ profile, draw, processBatch, deliveryTrigger });
})();
if (typeof module === "object") module.exports = OreBatch;
