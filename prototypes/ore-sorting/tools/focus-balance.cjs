"use strict";
// node tools/focus-balance.cjs [seed count] [first seed]
const assert=require("node:assert/strict");
const {MINERALS,RULES}=require("../game");
const {simulate,totals}=require("./early-balance.cjs");

// The decision only sees receipts, money and the target displayed in the shop.
function leader(state) {
  const recent=state.history.slice(-RULES.roundLength);
  const sales=id=>recent.reduce((sum,b)=>sum+b.bins[id].revenue,0);
  return [...MINERALS].sort((a,b)=>sales(b.id)-sales(a.id))[0].id;
}
const plans={
  none:null,
  calcite:s=>s.cash>=s.focusCost ? "calcite" : null,
  best:s=>s.cash>=s.focusCost ? leader(s) : null,
  surplus:s=>s.cash-s.focusCost>=s.goal ? leader(s) : null,
};

function measure(n,start) {
  assert.ok(Number.isSafeInteger(start) && start>=0 && Number.isSafeInteger(n) && n>0 && start+n<=2**32);
  const results=[];
  for(const profile of ["skip","first","focused","limited"]) {
    let baseline;
    for(const [plan,invest] of Object.entries(plans)) {
      if(invest && (profile==="first" || profile==="skip")) continue;
      const runs=Array.from({length:n},(_,i)=>simulate(start+i,profile,"full",invest));
      const summary=totals(runs);
      baseline ??= runs;
      const contracts=runs.flatMap(r=>r.stages.flatMap(s=>s.contract?[s.contract]:[]));
      const byMineral=Object.fromEntries(MINERALS.map(m=>[m.id,contracts.filter(c=>c.id===m.id).length]));
      results.push({profile,plan,...summary,contracts:contracts.length,byMineral,
        cost:contracts.reduce((sum,c)=>sum+c.cost,0),full:contracts.filter(c=>c.full).length,
        gained:runs.filter((r,i)=>r.won && !baseline[i].won).length,
        lost:runs.filter((r,i)=>!r.won && baseline[i].won).length});
    }
  }
  const peak=profiles=>Math.max(...results.filter(r=>profiles.includes(r.profile)).map(r=>r.peak));
  return {n,start,exploratory_ratio:peak(["focused"])/peak(["first","skip"]),results};
}
if(require.main===module) console.log(JSON.stringify(measure(Number(process.argv[2]??2048),Number(process.argv[3]??0))));
module.exports={leader,measure};
