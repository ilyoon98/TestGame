"use strict";
// node tools/mineral-balance.cjs 1024 [original|standard|special]
const assert = require("node:assert/strict");
const {OreSortingRun, RULES, AUGMENTS, EQUIPMENT, PROCESSES} = require("../game");
const {processBatch, draw, profile} = require("../batch");
const {shop, byPriority, picks} = require("./economy.cjs");

const builds = {
  calcite: {
    core:["whiteout","factory","expansion"],
    support:["mass","white","dust","motor","mono","majority","exchange"],
    gear:["scrap-press","calcite-polisher","calcite-press","calcite-vein","calcite-bin"],
  },
  malachite: {
    core:["evergreen","overgrowth","culture"],
    support:["green","harvest","limit","mass","overflow","double"],
    gear:["greenhouse","malachite-press","malachite-vein","scrap-press","malachite-bin"],
  },
  amethyst: {
    core:["engine","perfect","purity"],
    support:["amethyst","refiner","reclaim","crystal","parallel","limit","mass"],
    gear:["resonator","twin-crusher","amethyst-vein","amethyst-press","amethyst-bin"],
  },
  pyrite: {
    core:["roulette","scarcity","appraisal"],
    support:["gold","rush","small","royal","rare-sample","drill"],
    gear:["pyrite-scale","pyrite-press","pyrite-bin","mixed-counter","pyrite-vein"],
  },
};
const ids = Object.keys(builds);
// Keep the original four policies intact as a regression baseline. In paired
// trials both sides seek the same equipment. Nobody can peek at the ore roll.
const alternatives = {
  calcite: {
    core:["white","whiteout","double"],
    support:["dust","majority","royal","pair","shift","artisan"],
    gear:["calcite-bin","calcite-vein","calcite-press","scrap-value","mixed-counter"],
  },
  malachite: {
    core:["harvest","early","green"],
    support:["double","pair","royal","artisan","joint","mass"],
    gear:["malachite-bin","greenhouse","malachite-vein","malachite-press","mixed-counter"],
  },
  amethyst: {
    core:["crystal","parallel","early"],
    support:["pair","mass","chain","prism","double","drill","joint"],
    gear:["amethyst-bin","twin-crusher","amethyst-vein","amethyst-press","scrap-press"],
  },
  pyrite: {
    core:["rush","gold","appraisal"],
    support:["drill","mass","early","double","prism","royal","twins"],
    gear:["pyrite-bin","pyrite-vein","pyrite-press","pyrite-scale","scrap-press"],
  },
};
const policy = process.argv[3] || "original";
assert.ok(["original","standard","special"].includes(policy));
const strategy = policy === "original" ? builds : alternatives;
const special = policy === "special";
const turns = RULES.roundLength * RULES.finalRound;
const n = Number(process.argv[2] || 1024);
assert.ok(Number.isSafeInteger(n) && n > 0);
function record(seed) {
  return {seed, peak:0, count:0, total:0, income:0, early:0, top:0, turns:0, configured:0, triggered:0};
}
function track(run, b, id) {
  assert.equal(b.revenue, ids.reduce((sum,k)=>sum+b.bins[k].revenue,0));
  assert.ok(Number.isSafeInteger(b.revenue));
  const bin = b.bins[id];
  if (special && b.specialBins?.includes(id+"-bin")) {
    const source = PROCESSES[id+"-bin"].id;
    run.configured++;
    if (b.bonuses.some(bonus=>bonus.sourceId===source) ||
        b.contributions[id].some(entry=>entry.sourceId===source)) run.triggered++;
  }
  if (bin.revenue > run.peak) {run.peak = bin.revenue;run.peakTurn = b.turn;}
  run.count = Math.max(run.count,bin.count);
  run.total += b.revenue;
  run.income += bin.revenue;
  if (b.turn <= 2 * RULES.roundLength) run.early += bin.revenue;
  run.top = Math.max(run.top,b.revenue);
  run.turns++;
}
function play(seed,id) {
  const run = new OreSortingRun(seed);
  const {core,support,gear} = strategy[id];
  const seek = [...core,...support];
  const compare = byPriority([...seek,"reaction","cascade",...picks]);
  const r = record(seed);
  while (true) {
    let s = run.snapshot();
    if (["failed","complete"].includes(s.phase)) {
      r.won = s.phase === "complete";
      r.augments = s.augments.map(a=>a.id);
      return r;
    }
    if (s.picks.length) {
      // Keep useful cards, look for core pieces in the remaining free swaps.
      for(let i=0;i<3;i++) {
        if(s.picks.some(a=>core.includes(a.id))) break;
        if(!seek.includes(s.picks[i].id) && run.rerollAugment(i)) s=run.snapshot();
      }
      const pick = [...s.picks].sort(compare)[0];
      const drop = pick.mods.dual ? s.owned.slice(s.owned.length-s.dualDrops).map(o=>o.id) : [];
      assert.ok(run.chooseAugment(pick.id,drop));
      s=run.snapshot();
    }
    const purchases = shop(run,s,true,gear);
    if (special) run.configureBin(id+"-bin", true);
    run.startSorting();
    const b = run.settle();
    run.advance();
    const end = run.snapshot();
    const fee = s.roundTurn === RULES.roundLength && end.phase !== "failed" ? s.goal : 0;
    assert.equal(s.cash - purchases.spending + b.revenue - fee, end.cash);
    track(r,b,id);
  }
}
// Fixed equipment and augment budget. Ores are rerolled from the same seed each turn.
// Each test kit has two legendary, two rare, one normal augment and four machines.
const kits = {
  calcite:["factory","whiteout","expansion","white","mass"],
  malachite:["evergreen","overgrowth","harvest","green","limit"],
  amethyst:["engine","perfect","crystal","chain","overflow"],
  pyrite:["roulette","scarcity","appraisal","gold","royal"]
};
function fixed(id) {
  const pairedKits = {
    calcite:["whiteout","double","white","pair","dust"],
    malachite:["double","royal","harvest","early","green"],
    amethyst:["parallel","double","early","pair","crystal"],
    pyrite:["royal","double","rush","appraisal","gold"],
  };
  const loadout=[...(policy==="original"?kits:pairedKits)[id], ...strategy[id].gear.slice(0,4)];
  const items=loadout.map(name=>special && PROCESSES[name] || [...AUGMENTS,...EQUIPMENT].find(item=>item.id===name));
  const {minerals}=profile(items);
  assert.deepEqual(["legendary","rare","normal"].map(t=>items.filter(i=>i.tier===t).length),[2,2,1]);
  const runs=[];
  for(let seed=0;seed<Math.min(n,128);seed++) {
    const r=record(seed);
    let carry=0;
    for(let t=1;t<=turns;t++){
      let x=Math.imul(seed^0x5be0cd19,0x85ebca6b)^Math.imul(t,0x9e3779b1);
      const rand=()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296};
      const ores=Array.from({length:RULES.oreCount},()=>draw(rand(),minerals));
      const b=processBatch(ores,items,t,rand,{carry});
      carry=b.nextCarry;
      track(r,b,id);
    }
    runs.push(r);
  }
  const {peakMedian,peakP90,cap,over500k} = summarize(runs);
  return {loadout:items.map(item=>item.id),n:runs.length,peakMedian,peakP90,cap,over500k};
}
function summarize(runs) {
  const sorted=runs.slice().sort((a,b)=>a.peak-b.peak);
  const at=q=>sorted[Math.ceil(q*runs.length)-1].peak;
  const count=fn=>runs.filter(fn).length;
  return {wins:count(r=>r.won),
    earlyMedian:runs.map(r=>r.early).sort((a,b)=>a-b)[Math.ceil(runs.length/2)-1],
    peakMedian:at(.5),peakP90:at(.9),peakP99:at(.99),highest:sorted.at(-1),
    cap:count(r=>r.count===999),maxCount:Math.max(...runs.map(r=>r.count)),
    over500k:count(r=>r.peak>=500000),dominantWins:count(r=>r.won && r.income>=r.total/2)};
}
for(const id of ids) {
  const runs=Array.from({length:n},(_,seed)=>play(seed,id));
  const passed = Array.from({length:RULES.finalRound},(_,i)=>
    runs.filter(r=>r.won || r.turns>(i+1)*RULES.roundLength).length);
  const usage = special ? {
    configured:runs.reduce((sum,r)=>sum+r.configured,0),
    triggered:runs.reduce((sum,r)=>sum+r.triggered,0),
    neverTriggered:runs.filter(r=>r.configured && !r.triggered).length,
    neverInstalled:runs.filter(r=>!r.configured).length,
  } : undefined;
  console.log(JSON.stringify({id,n,policy,...summarize(runs),passed,usage,fixed:fixed(id)}));
}
