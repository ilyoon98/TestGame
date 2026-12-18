"use strict";
// node tools/economy.cjs 2048 [path to a historical game.js] > economy.json
const assert = require("node:assert/strict");
const { resolve } = require("node:path");
const { OreSortingRun, RULES } = require(require.main === module && process.argv[3] ? resolve(process.argv[3]) : "../game");

const picks = ["engine","parallel","clone","early","mass","white","mono","prism","share","harvest","pair","echo","twins","majority","dust","fund"];
function byPriority(ids) {
  const rank = item => ids.includes(item.id) ? ids.indexOf(item.id) : ids.length;
  return (a,b) => rank(a) - rank(b);
}

function shopPriority(state, preferredGear = []) {
  const has = id => state.augments.some(a => a.id === id);
  const priority = ["slot-kit", ...preferredGear];
  if (has("engine") || has("amethyst")) priority.push("resonator","twin-crusher","amethyst-vein","amethyst-press","amethyst-bin");
  if (has("harvest") || has("green")) priority.push("greenhouse","malachite-vein","malachite-press","malachite-bin");
  if (has("rush") || has("gold")) priority.push("pyrite-vein","pyrite-scale","pyrite-press");
  priority.push("scrap-press","calcite-polisher","calcite-press","greenhouse","relay","calcite-vein","feeder","scrap-value","mixed-counter");
  return priority;
}

function shop(run, state, focused, preferredGear = [], onBuy) {
  const has = id => state.augments.some(a => a.id === id);
  const priority = shopPriority(state,preferredGear);
  const compare = byPriority(priority);
  const reserve = state.roundTurn === RULES.roundLength ? state.goal : 0;
  let rerolls = 0, swaps = 0, expansion = 0, s = state;
  for (;;) {
    if (focused && has("motor") && !s.motor && s.owned.length < s.capacity) {
      const target = s.owned.filter(item => item.motorKey).sort(compare)[0];
      if (target && run.connectMotor(target.id)) s = run.snapshot();
    }
    const budget = s.cash - reserve;
    const worst = [...s.owned].sort(compare).at(-1);
    const options = s.offers.filter(o => !o.sold && o.cost <= budget);
    if (focused) options.sort(compare);
    const item = options.find(o => !o.needsSwap || (focused && compare(o,worst) < 0));
    // A kit never needs a free slot. Buy a permanent bay only with money for a module too.
    const extra = options.find(o => o.needsSwap && o.cost + s.expansionCost <= budget);
    if (!item?.slots && extra && s.expansionCost != null) {
      expansion += s.expansionCost;
      assert.ok(run.expandSlots());
    } else if (item) {
      assert.ok(run.buy(item.id, item.needsSwap ? worst.id : undefined));
      onBuy?.(item, s);
      if (item.needsSwap) swaps++;
    } else if (focused && rerolls < 2 && s.canRerollShop && budget >= s.shopRerollCost + 34 * 4 ** (s.round - 1)
        && (s.capacity !== s.owned.length || !s.kitInstalled || priority.indexOf(worst.id) < 0 || priority.indexOf(worst.id) >= s.capacity)) {
      assert.ok(run.rerollShop());
      rerolls++;
    } else break;
    s = run.snapshot();
  }
  return { spending: state.cash - s.cash, swaps, expansion, kit: Number(!!s.kitInstalled), installed: s.owned.length, slots: s.capacity ?? null };
}

function simulate(seed, focused, rows, stats) {
  const run = new OreSortingRun(seed);
  let reachedCap = false;
  for (const row of rows) {
    let s = run.snapshot();
    if (s.phase === "failed") return false;
    if (s.picks.length) {
      const pick = focused ? [...s.picks].sort(byPriority(picks))[0] : s.picks[0];
      const drop = pick.mods.dual ? s.owned.slice(s.owned.length - s.dualDrops).map(o => o.id) : [];
      assert.ok(run.chooseAugment(pick.id, drop));
      s = run.snapshot();
    }
    const purchases = shop(run,s,focused);
    run.startSorting();
    const b = run.settle();
    if (b.capped && !reachedCap) {
      stats.cappedRuns++;
      reachedCap = true;
    }
    const metFirst = s.roundTurn===1 && (run.snapshot().submittable ?? (s.cash-purchases.spending+b.revenue)) >= s.goal;
    run.advance();
    const end = run.snapshot();
    const submitted = s.roundTurn === RULES.roundLength && end.phase !== "failed" ? s.goal : 0;
    assert.equal(s.cash - purchases.spending + b.revenue - submitted, end.cash);
    row.push({ ...purchases, cash:end.cash, revenue:b.revenue, cap:Number(b.capped),
      metFirst,
      engine:Number(s.augments.some(a => a.id === "engine")), jackpot:Number(b.jackpots > 0) });
  }
  return run.snapshot().phase === "complete";
}

function summarize(row, index) {
  const count = row.length;
  if (!count) return {turn:index+1, count};
  const mean = key => row.reduce((a,b)=>a+b[key],0)/count;
  const sorted = key => row.map(r => r[key]).sort((a,b)=>a-b);
  const median = values => (values[Math.floor((count-1)/2)]+values[Math.floor(count/2)])/2;
  const sales = sorted("revenue");
  const uncapped = row.filter(r => !r.cap).map(r => r.revenue).sort((a,b) => a-b);
  const total = sales.reduce((sum, x) => sum + x, 0);
  return {turn:index+1,count,firstMet:row.filter(r=>r.metFirst).length,avg:mean("revenue"),median:median(sales),p90:sales[Math.ceil(.9*count)-1],
    max:sales.at(-1),cash:median(sorted("cash")),spending:mean("spending"),installed:mean("installed"),
    slots:row[0].slots === null ? null : mean("slots"), kit:mean("kit"), expansion:mean("expansion"),
    swaps:mean("swaps"),jackpot:mean("jackpot"), cap:mean("cap"),engine:mean("engine"),
    capShare:total ? 1-uncapped.reduce((sum,x)=>sum+x,0)/total : 0,
    otherAvg:uncapped.length ? uncapped.reduce((sum,x)=>sum+x,0)/uncapped.length : null};
}
module.exports = {shop, shopPriority, byPriority, picks};
if (require.main === module) {
  const n = Number(process.argv[2] || 2048);
  assert.ok(Number.isSafeInteger(n) && n > 0);
  const report = {n, goals:RULES.goals.slice(0,RULES.finalRound)};
  for (const policy of ["focused", "first"]) {
    const rows = Array.from({length:RULES.finalRound * RULES.roundLength},()=>[]);
    const stats = {wins:0, cappedRuns:0};
    for (let seed = 0;seed<n;seed++) if (simulate(seed,policy==="focused",rows,stats)) stats.wins++;
    report[policy] = {...stats, turns:rows.map(summarize)};
  }
  console.log(JSON.stringify(report));
}
