"use strict";
// node tools/bin-balance.cjs 1024
const assert = require("node:assert/strict");
const {OreSortingRun, RULES, PROCESSES} = require("../game");
const {shop, picks, byPriority} = require("./economy.cjs");

const count = Number(process.argv[2] || 1024);
assert.ok(Number.isSafeInteger(count) && count>0);
const bins = ["pyrite-bin","calcite-bin","malachite-bin","amethyst-bin"];
const priority = [...bins,"scrap-press","greenhouse","pyrite-vein","twin-crusher"];
const choose = byPriority(picks);

function trial(policy) {
  const passed = RULES.goals.map(()=>0);
  const income = [];
  const used = bins.map(()=>0);
  const clears = new Set();
  let capped = 0, multi = 0;
  for (let seed=0;seed<count;seed++) {
    const run = new OreSortingRun(seed);
    let peak=0, cap=false, multiple=false;
    for(;;) {
      let state = run.snapshot();
      if (state.picks.length) {
        const pick = [...state.picks].sort(choose)[0];
        const drop = pick.mods.dual ? state.owned.slice(0,state.dualDrops).map(o=>o.id) : [];
        assert.ok(run.chooseAugment(pick.id,drop));
        state = run.snapshot();
      }
      const purchase = shop(run,state,true,policy==="mixed"?[]:priority);
      const installed = run.snapshot().owned.filter(o=>PROCESSES[o.id]);
      const preferred = bins.find(id=>installed.some(item=>item.id===id));
      for(const item of installed) {
        const on = policy==="all" || (policy==="one" && item.id===preferred);
        assert.ok(run.configureBin(item.id,on));
        if(on) used[bins.indexOf(item.id)]++;
      }
      assert.ok(run.startSorting());
      const batch=run.settle();
      cap ||= batch.capped;
      peak=Math.max(peak,batch.revenue);
      multiple ||= batch.specialBins.length>1;
      run.advance();
      const next=run.snapshot();
      const paid = state.roundTurn===RULES.roundLength && next.phase!=="failed";
      assert.equal(next.cash,state.cash-purchase.spending+batch.revenue-(paid?state.goal:0));
      if(paid) passed[state.round-1]++;
      if(next.phase==="complete") clears.add(seed);
      if(next.phase==="complete" || next.phase==="failed") break;
    }
    if(cap) capped++;
    if(multiple) multi++;
    income.push(peak);
  }
  income.sort((a,b)=>a-b);
  const quantile = q=>income[Math.ceil(count*q)-1];
  console.log(JSON.stringify({policy,count,passed,capped,multi,used,median:quantile(.5),p90:quantile(.9)}));
  return clears;
}

const results = ["mixed","standard","one","all"].map(trial);
const only = (a,b)=>[...a].filter(seed=>!b.has(seed)).length;
console.log(JSON.stringify({allOverOne:only(results[3],results[2]),oneOverAll:only(results[2],results[3])}));
