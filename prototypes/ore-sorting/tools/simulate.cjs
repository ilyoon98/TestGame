"use strict";
const { OreSortingRun } = require("../game");

function simulate(seed, policy) {
  const r = new OreSortingRun(seed);
  let buys = 0, jackpots = 0, cap = false, revenue = 0, turns = 0, firstJackpot;
  const priority = ["parallel", "clone", "early", "mass", "white", "mono", "prism", "share", "harvest", "pair", "echo", "twins", "majority", "dust", "fund"];
  const gear = ["scrap-press", "calcite-polisher", "calcite-press", "greenhouse", "relay", "calcite-vein", "feeder", "scrap-value", "mixed-counter"];
  function preferred(list, ids) {
    return ids.map(id => list.find(item => item.id === id)).find(Boolean);
  }
  while (true) {
    const s = r.snapshot();
    if (s.phase === "failed" || s.phase === "complete") return {
      stages: s.round - Number(s.phase === "failed"), seed, buys, jackpots, cap, turns, revenue, firstJackpot,
    };
    if (s.picks.length) {
      const pick = policy === "focused" && preferred(s.picks, priority) || s.picks[0];
      const drop = pick.mods.dual ? s.owned.slice(0, s.dualDrops).map(o => o.id) : [];
      if (!r.chooseAugment(pick.id, drop)) throw Error("invalid pick");
      continue;
    }
    if (policy === "focused" && s.owned.length === s.capacity && s.expansionCost != null &&
        s.cash >= s.expansionCost + s.goal) r.expandSlots();
    const market = r.snapshot();
    const options = market.offers.filter(item => !item.sold && !item.needsSwap && item.cost <= market.cash);
    const item = policy === "focused" ? preferred(options, ["slot-kit", ...gear]) : policy === "first" ? options[0] : null;
    if (item && r.buy(item.id)) buys++;
    r.startSorting();
    const b = r.settle();
    if (b.jackpots) firstJackpot ??= s.turn;
    jackpots += b.jackpots;
    turns++;
    revenue += b.revenue;
    cap ||= b.capped;
    r.advance();
  }
}

if (require.main === module) {
  const n = Number(process.argv[2] || 256);
  for (const policy of ["skip", "first", "focused"]) {
    const runs = Array.from({ length: n }, (_, seed) => simulate(seed, policy));
    const pct = test => Math.round(1000 * runs.filter(test).length / n) / 10;
    const mean = key => Number((runs.reduce((sum, r) => sum + r[key], 0) / n).toFixed(1));
    console.log({ policy, n, stagePassPct: [1,2,3,4,5].map(stage => pct(r => r.stages >= stage)),
      capPct: pct(r => r.cap), jackpotPct: pct(r => r.jackpots > 0), firstTurnJackpot: runs.find(r => r.firstJackpot === 1)?.seed,
      avgBuys: mean("buys"), avgTurns: mean("turns"), avgRevenue: mean("revenue") });
  }
}
module.exports = simulate;
