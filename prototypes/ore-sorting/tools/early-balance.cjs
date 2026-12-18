"use strict";
// node tools/early-balance.cjs [number of seeds] [first seed]
const assert = require("node:assert/strict");
const {OreSortingRun, RULES} = require("../game");
const {byPriority, picks, shop, shopPriority} = require("./economy.cjs");
const {slip} = require("./stage-balance.cjs");
const compare = byPriority(picks);
const submit = {
  full: () => false,
  early: () => true,
  // Save enough for a 65-coin machine at the next stage's price scale.
  reserve: s => s.round === RULES.finalRound || (!s.carry && s.early.remaining >=
    65 * 4 ** s.round * 2 ** Math.floor(s.owned.length / 3)),
  preview(s,run,attentive) {
    if (s.round === RULES.finalRound) return true;
    if (s.carry || !attentive(4)) return false;
    const priority=shopPriority(s);
    const rank=byPriority(priority);
    const worst=[...s.owned].sort(rank).at(-1);
    return run.submissionPreview().extras.some(o=>o.cost<=s.early.remaining && priority.includes(o.id)
      && (o.slots || s.owned.length<s.capacity || rank(o,worst)<0));
  },
};

function simulate(seed, profile, timing, invest) {
  const run = new OreSortingRun(seed);
  const stages = [];
  let sales=0, spent=0, paid=0, turns=0, jackpots=0, capped=0, offers=0, purchases=0;
  const minerals = Object.create(null);
  let failure = null;
  for (;;) {
    let s = run.snapshot();
    if (s.phase === "complete" || s.phase === "failed") break;
    const attentive = channel => profile==="focused" ||
      (profile==="limited" && slip(seed,s.turn,channel)>=.20);
    if (s.picks.length) {
      const pick = attentive(1) ? [...s.picks].sort(compare)[0] : s.picks[0];
      const drops = pick.mods.dual ? s.owned.slice(s.owned.length-s.dualDrops).map(o=>o.id) : [];
      assert.ok(run.chooseAugment(pick.id,drops));
      s = run.snapshot();
    }
    if (s.roundTurn===1) {
      stages.push({eligible:0, skipped:0, passed:false, firstBuys:0, extraBuys:0, kept:0});
    }
    const stage=stages.at(-1);
    assert.equal(stages.length,s.round);
    if (s.early) {
      stage.eligible++;
      if (submit[timing](s,run,attentive)) {
        assert.ok(run.submitEarly());
        stage.skipped=s.early.skipped;
        stage.passed=true;
        paid+=s.goal;
        continue;
      }
    }
    const skip = profile==="skip" || (profile==="limited" && slip(seed,s.turn,3)<.10);
    const bonusItems = new Set();
    const before = purchases;
    if (!skip) {
      offers+=s.offers.length;
      spent+=shop(run,s,attentive(2),[],(item,state)=>{
        purchases++;
        if (s.roundTurn!==1) return;
        stage.firstBuys++;
        if (state.offers.indexOf(item)>=RULES.shopSize) {
          stage.extraBuys++;
          bonusItems.add(item.id);
        }
      }).spending;
    }
    let invested = false;
    if (invest && !skip && s.focusCost !== null && attentive(5)) {
      const ready=run.snapshot();
      const id=invest(ready);
      if (id) {
        assert.ok(run.focusVein(id));
        spent+=ready.focusCost;
        stage.contract={id, cost:ready.focusCost, turn:s.roundTurn, full:ready.owned.length===ready.capacity};
        invested=true;
      }
    }
    if (bonusItems.size) {
      const ready=run.snapshot();
      stage.kept=ready.owned.filter(o=>bonusItems.has(o.id)).length+Number(bonusItems.has("slot-kit"));
    }
    assert.ok(run.startSorting());
    const batch=run.settle();
    turns++;
    for (const event of batch.events) if (event.type==="crack")
      minerals[event.mineral]=(minerals[event.mineral]??0)+1;
    sales+=batch.revenue;
    jackpots+=batch.jackpots;
    capped+=Number(batch.capped);
    assert.ok(run.advance());
    if (s.roundTurn===RULES.roundLength) {
      const end=run.snapshot();
      if (end.phase==="failed") {
        const reason = end.cash>=s.goal ? "sales" : end.stageRevenue>=s.goal ? "cash" : "both";
        failure=reason+"-"+(invested?"focus":purchases>before?"buy":"operate");
      } else {
        stage.passed=true;
        paid+=s.goal;
      }
    }
  }
  const end=run.snapshot();
  assert.equal(end.cash,RULES.startingCash+sales-spent-paid);
  assert.equal(turns+stages.reduce((n,s)=>n+s.skipped,0),end.turn);
  assert.equal(turns,end.history.length);
  return {sales,spent,turns,jackpots,capped,offers,purchases,minerals,stages,failure,won:end.phase==="complete"};
}

function totals(runs) {
  const sum = fn => runs.reduce((n,r)=>n+fn(r),0);
  const median = runs.map(r=>r.sales).sort((a,b)=>a-b);
  const failures={}, minerals={};
  for (const r of runs) {
    if (r.failure) failures[r.failure]=(failures[r.failure]??0)+1;
    for (const [id,n] of Object.entries(r.minerals)) minerals[id]=(minerals[id]??0)+n;
  }
  const stages=RULES.goals.map((goal,i)=>{
    const rows=runs.map(r=>r.stages[i]).filter(Boolean);
    const next=runs.filter(r=>r.stages[i]?.skipped && r.stages[i+1]).map(r=>r.stages[i+1]);
    return {goal, entered:rows.length, passed:rows.filter(s=>s.passed).length,
      eligible:rows.filter(s=>s.eligible).length, opportunities:rows.reduce((a,s)=>a+s.eligible,0),
      submitted:rows.filter(s=>s.skipped).length, skipped:rows.reduce((a,s)=>a+s.skipped,0),
      next:next.length, bought:next.filter(s=>s.firstBuys).length,
      extra:next.filter(s=>s.extraBuys).length, kept:next.filter(s=>s.kept).length,
      nextPassed:next.filter(s=>s.passed).length};
  });
  return {wins:sum(r=>Number(r.won)),turns:sum(r=>r.turns),sales:sum(r=>r.sales),peak:median.at(-1),
    median:(median[(runs.length-1)>>1]+median[runs.length>>1])/2,
    spent:sum(r=>r.spent),offers:sum(r=>r.offers),purchases:sum(r=>r.purchases),
    capped:sum(r=>r.capped),jackpots:sum(r=>r.jackpots),failures,minerals,stages};
}

function compareRuns(n, start=0) {
  assert.ok(Number.isSafeInteger(n) && n>0 && Number.isSafeInteger(start) && start>=0 && start+n<=2**32);
  const reports={};
  for (const profile of ["skip","first","focused","limited"]) {
    const sample = timing=>Array.from({length:n},(_,i)=>simulate(start+i,profile,timing));
    const full=sample("full");
    reports[profile]={full:totals(full)};
    if (profile==="skip" || profile==="first") continue;
    for (const timing of ["early","reserve","preview"]) {
      const variant=sample(timing);
      const report=totals(variant);
      report.gained=variant.filter((r,i)=>r.won && !full[i].won).length;
      report.lost=variant.filter((r,i)=>!r.won && full[i].won).length;
      reports[profile][timing]=report;
    }
  }
  const ratio=Math.max(...Object.values(reports.focused).map(r=>r.peak)) /
    Math.max(reports.skip.full.peak,reports.first.full.peak);
  return {n,start,ratio,reports};
}
module.exports={simulate, compareRuns, totals};
if(require.main===module) console.log(JSON.stringify(compareRuns(Number(process.argv[2]??2048),Number(process.argv[3]??0))));
