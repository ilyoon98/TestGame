"use strict";

const OreBatch = (() => {
  const { MINERALS, RULES } = typeof module === "object" ? require("./catalog") : OreCatalog;
  function profile(items) {
    const mods = Object.create(null);
    const sources = Object.create(null);
    for (const item of items) {
      for (const [key, value] of Object.entries(item.mods)) {
        mods[key] = (mods[key] ?? 0) + value;
        (sources[key] ??= []).push(item);
      }
    }
    const weights = MINERALS.map(m => m.weight * 2 ** (mods[m.id + "Weight"] || 0));
    const total = weights.reduce((a, b) => a + b);
    const minerals = MINERALS.map((m, i) => Object.freeze({
      ...m, weight: weights[i], chance: weights[i] / total,
      base: (m.price + (mods.price || 0) + (mods[m.id + "Price"] || 0)) * (mods.royal ? 3 : 1),
    }));
    return { minerals: Object.freeze(minerals), mods, sources, threshold: mods.early ? 8 : 10 };
  }

  function draw(roll, minerals) {
    for (const mineral of minerals) {
      roll -= mineral.chance;
      if (roll < 0) return mineral.id;
    }
    return minerals.at(-1).id;
  }

  function multiplier(count, { mods, threshold }) {
    if (count < threshold) return RULES.multipliers[count];
    return 50 + Math.max(0, count - 10) * (mods.limit || 0);
  }

  function quote(mineral, count, factor, mods) {
    const price = mineral.base + Math.floor(Math.min(count, 10) / 2) * (mods.pair || 0)
      + Math.floor(Math.min(count, 10) / 3) * (mods.counter || 0);
    const units = count + (mods.overflow ? 2 * Math.max(0, count - 10) : 0);
    const scale = mods.double ? 2 ** Math.min(3, Math.floor(count / 10)) : 1;
    return Object.freeze({ count, price, multiplier: factor * scale, revenue: Math.floor(units * price * factor * scale) });
  }

  // Each delivery pays only the difference between the old and new batch valuations.
  function processBatch(ores, items, turn, random) {
    const setup = profile(items);
    const { minerals, mods, sources, threshold } = setup;
    const events = [];
    const returns = [];
    const bins = Object.fromEntries(minerals.map(m => [m.id, quote(m, 0, 1, mods)]));
    const rawCounts = Object.fromEntries(minerals.map(m => [m.id, 0]));
    const initial = { ...rawCounts };
    for (const id of ores) initial[id]++;
    const ranked = minerals.filter(m => initial[m.id]).sort((a, b) => b.price - a.price);
    const extreme = fn => ranked.find(m => initial[m.id] === fn(...ranked.map(x => initial[x.id]))).id;
    let revenue = 0, activations = 0, broken = 0, recycled = 0, largestBatch = 0, jackpots = 0;
    let previous = null, capped = false;

    function deliver(id, origin = null) {
      if (capped) return;
      const count = bins[id].count + 1;
      largestBatch = Math.max(largestBatch, count);
      const jackpot = count === threshold;
      if (jackpot) jackpots++;
      const before = revenue;
      const updated = {};
      for (const mineral of minerals) {
        const current = mineral.id === id;
        const prev = bins[mineral.id];
        if (!current && (!mods.share || !prev.count)) continue;
        const size = current ? count : prev.count;
        const next = quote(mineral, size, multiplier(mods.share ? largestBatch : size, setup), mods);
        if (!current && next.revenue === prev.revenue) continue;
        revenue += next.revenue - prev.revenue;
        bins[mineral.id] = updated[mineral.id] = next;
      }
      capped = count >= RULES.refeedLimit;
      const triggers = origin ? [origin] : [];
      const mark = key => triggers.push(...(sources[key] || []));
      const start = returns.length;
      function enqueue(mineral, key) {
        returns.push({ id: mineral, source: events.length, item: sources[key][0] });
      }
      if (!capped) {
        if (id === "amethyst" && count % 3 === 0 && mods.refeed && (broken <= ores.length || mods.resonance)) {
          if (broken > ores.length) mark("resonance");
          const strongest = sources.refeed.reduce((a, b) => a.mods.refeed > b.mods.refeed ? a : b);
          triggers.push(strongest);
          for (let i = 0; i < strongest.mods.refeed; i++) returns.push({ id, source: events.length, item: strongest });
        }
        if (jackpot && mods.bonus) {
          mark("bonus");
          for (let i = 0; i < mods.bonus; i++) enqueue(draw(random(), minerals), "bonus");
        }
        if (broken === 1 && !origin && mods.replay) enqueue(id, "replay");
        if (broken === ores.length && !origin) {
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
        source: origin?.name ?? "원석", effects: Object.freeze(triggers.map(item => item.id)),
      }));
      if (count === 1) {
        copies(id, id + "Copy");
        copies(id, "prism");
        if (id === "pyrite") copies(id, "gold");
        if (id === "malachite") copies(id, "green");
      }
      if (id === "malachite" && count === 3) copies(id, "greenhouse");
      if (count === 4) copies(id, "press");
      if (id === "calcite" && count === 5) copies(id, "polish");
      if (count === 6) copies(id, "mass");
      if (id === "calcite" && count === 7) copies(id, "white");
    }

    function copies(id, key) {
      for (const item of sources[key] ?? []) {
        for (let i = 0; i < item.mods[key] && !capped; i++) deliver(id, item);
      }
    }
    function crack(id, entry) {
      rawCounts[id]++;
      events.push(Object.freeze({ type: "crack", mineral: id, index: ++broken, returnSource: entry?.source ?? null }));
      deliver(id, entry?.item);
      copies(id, "parallel");
      if (previous === id) copies(id, "chain");
      previous = id;
      if (id === "amethyst") {
        if (rawCounts[id] % 2 === 0) copies(id, "twin");
        if (rawCounts[id] % 3 === 0) copies(id, "crystal");
      }
      if (id === "malachite") copies(id, "harvest");
      if (id === "pyrite") copies(id, "rush");
      if (broken === 1) copies(id, "first");
      if (broken === ores.length) {
        copies(id, "last");
        if (mods.twins) for (const m of ranked) if (initial[m.id] === 2) copies(m.id, "twins");
        if (mods.least) copies(extreme(Math.min), "least");
        if (mods.most) copies(extreme(Math.max), "most");
      }
    }
    for (const id of ores) crack(id);
    while (!capped && recycled < returns.length) {
      const entry = returns[recycled++];
      crack(entry.id, entry);
    }
    return Object.freeze({ turn, revenue, activations, largestBatch, jackpots, recycled, capped,
      rawCounts: Object.freeze(rawCounts), bins: Object.freeze(bins), events: Object.freeze(events) });
  }
  return Object.freeze({ profile, draw, processBatch });
})();
if (typeof module === "object") module.exports = OreBatch;
