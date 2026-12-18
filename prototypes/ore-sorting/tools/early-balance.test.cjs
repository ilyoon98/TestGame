"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {simulate,compareRuns} = require("./early-balance.cjs");

test("같은 시드·구매 조건의 비교에서 최초 조기 제출 전까지 결과가 일치한다",()=>{
  const result=compareRuns(24);
  for(const profile of ["focused","limited"]) {
    const {full,early,preview}=result.reports[profile];
    assert.equal(full.stages[0].eligible,early.stages[0].submitted);
    assert.equal(full.stages[0].eligible,preview.stages[0].eligible);
    for (const row of [full,early,preview]) {
      assert.equal(row.wins+Object.values(row.failures).reduce((a,b)=>a+b,0),24);
      assert.equal(row.turns+row.stages.reduce((a,s)=>a+s.skipped,0),
        row.stages.reduce((a,s)=>a+4*s.entered,0));
      assert.ok(row.stages.every(s=>s.kept<=s.extra && s.extra<=s.bought && s.bought<=s.next));
    }
    assert.equal(early.wins,full.wins+early.gained-early.lost);
  }
  assert.deepEqual(simulate(196,"focused","preview"),simulate(196,"focused","preview"));
});
