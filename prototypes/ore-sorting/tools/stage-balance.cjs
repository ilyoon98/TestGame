"use strict";
// node tools/stage-balance.cjs 2048 [path to historical game.js] [starting seed]
const assert = require("node:assert/strict");
const {resolve} = require("node:path");
const {shop, picks, byPriority} = require("./economy.cjs");
const cli = require.main === module;
const {OreSortingRun, RULES} = require(cli && process.argv[3] ? resolve(process.argv[3]) : "../game");
const n = Number(cli && process.argv[2] || 2048), start = Number(cli && process.argv[4] || 0);
assert.ok(Number.isSafeInteger(n) && n>0 && Number.isSafeInteger(start) && start>=0);
const compare = byPriority(picks);

// Same attention slips at the same turn under every price schedule.
// This stream never reads an ore, future offer, or the game's random state.
function slip(seed,turn,channel) {
  let x = Math.imul(seed+1,0x9e3779b1) ^ Math.imul(turn,0x85ebca6b) ^ Math.imul(channel,0xc2b2ae35);
  x = Math.imul(x ^ (x>>>16),0x7feb352d);
  x = Math.imul(x ^ (x>>>15),0x846ca68b);
  return ((x ^ (x>>>16))>>>0)/4294967296;
}

function simulate(policy) {
  const stages = RULES.goals.map(goal=>({goal,entered:0,passed:0,firstMet:[0,0,0,0],lostAfterMet:0,
    fundedAtEntry:0,fundedAfterShop:0,fundedAtEntryAndMetFirst:0,earnedFirst:0,cashOnlyFailures:0,salesOnlyFailures:0}));
  let peak=0, turns=0, spareTurns=0, totalEarned=0, totalSpent=0, capped=0;
  for(let seed=start;seed<start+n;seed++){
    const run = new OreSortingRun(seed);
    let met=0, score=0, hitCap=false;
    for(let t=1;t<=RULES.finalRound*RULES.roundLength;t++){
      const precise = policy==="focused";
      const attentive = channel => precise || (policy==="limited" && slip(seed,t,channel)>=.20);
      let s=run.snapshot();
      if(s.picks.length){
        const pick = attentive(1) ? [...s.picks].sort(compare)[0] : s.picks[0];
        const drop = pick.mods.dual ? s.owned.slice(s.owned.length-s.dualDrops).map(o=>o.id) : [];
        assert.ok(run.chooseAugment(pick.id,drop));
        s=run.snapshot();
      }
      const stage=stages[s.round-1];
      if(s.roundTurn===1){
        stage.entered++; met=0;
        if(s.cash>=s.goal) stage.fundedAtEntry++;
      }
      const skip = policy==="skip" || (policy==="limited" && slip(seed,t,3)<.10);
      const spent = skip ? 0 : shop(run,s,attentive(2)).spending;
      assert.ok(run.startSorting());
      const b=run.settle();
      const available = s.cash-spent+b.revenue;
      turns++;
      score+=b.revenue;
      totalSpent+=spent;
      hitCap ||= b.capped;
      if(s.roundTurn===1){
        if(s.cash-spent>=s.goal) stage.fundedAfterShop++;
        if(b.revenue>=s.goal) stage.earnedFirst++;
      }
      // Older snapshots used only the wallet. Compare both rule sets without
      // changing purchase choices or advancing the random stream.
      const review=run.snapshot();
      assert.equal(review.cash,available);
      if(!met && (review.submittable??available)>=s.goal){
        if(s.roundTurn===1 && s.cash>=s.goal) stage.fundedAtEntryAndMetFirst++;
        met=s.roundTurn;
        stage.firstMet[met-1]++;
        spareTurns+=RULES.roundLength-met;
      }
      run.advance();
      const end=run.snapshot();
      const paid=s.roundTurn===RULES.roundLength && end.phase!=="failed";
      assert.equal(end.cash,available-(paid?s.goal:0));
      if(paid) stage.passed++;
      if(end.phase==="failed"){
        if(available>=s.goal) stage.salesOnlyFailures++;
        if(available<s.goal && review.stageRevenue>=s.goal) stage.cashOnlyFailures++;
        if(met) stage.lostAfterMet++;
        break;
      }
    }
    totalEarned+=score;
    peak=Math.max(peak,score);
    if(hitCap)capped++;
  }
  return {policy,n,start,stages,peak,turns,spareTurns,totalEarned,totalSpent,capped};
}
module.exports = {slip};
if (cli) for(const policy of ["limited","focused","first","skip"]) console.log(JSON.stringify(simulate(policy)));
