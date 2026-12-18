"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const {OreSortingRun, RULES, MINERALS} = require("../game");

function choose(run) {
  const s=run.snapshot();
  if(s.picks.length) assert.ok(run.chooseAugment(s.picks[0].id));
}
function operate(run) {
  const events=run.startSorting();
  assert.ok(events);
  const batch=run.settle();
  assert.ok(run.advance());
  return batch;
}
function ready(seed,turn=9) {
  const run=new OreSortingRun(seed);
  for(let t=1;t<=turn;t++) {
    choose(run);
    const s=run.snapshot();
    assert.equal(s.phase,"ready");
    assert.equal(s.turn,t);
    if(t===turn) break;
    const offer=s.offers.find(o=>!o.needsSwap && o.cost<=s.cash);
    if(offer) assert.ok(run.buy(offer.id));
    operate(run);
  }
  return run;
}

test("광맥 집중은 3스테이지부터 허용하며 잔액 부족, 잘못된 광물과 가동 중 요청을 거부한다",()=>{
  for(const t of [1,5,8]) {
    const run=ready(606,t);
    assert.equal(run.snapshot().focusCost,null);
    assert.equal(run.previewFocus("malachite"),null);
    assert.equal(run.focusVein("malachite"),false);
  }
  const poor=ready(403);
  const before=poor.snapshot();
  assert.ok(before.focusCost>before.cash);
  assert.ok(poor.previewFocus("calcite"));
  assert.equal(poor.focusVein("calcite"),false);
  assert.deepEqual(poor.snapshot(),before);
  const run=ready(606);
  assert.equal(run.focusVein("unknown"),false);
  assert.equal(run.previewFocus("unknown"),null);
  run.startSorting();
  assert.equal(run.focusVein("calcite"),false);
  run.settle();
  assert.equal(run.focusVein("calcite"),false);
});

test("계약비는 단계 목표의 10%와 최근 가동 평균의 40% 중 큰 금액이다",()=>{
  assert.equal(ready(606).snapshot().focusCost,6000);
  const rich=ready(295).snapshot();
  assert.equal(rich.focusCost,9583);
  assert.equal(rich.focusCost,Math.ceil(rich.average*RULES.focusAverageRate/100));
});

test("칸이 가득 차도 한 광물만 계약하고 같은 확률을 미리보기와 실제 파쇄에 사용한다",()=>{
  const run=ready(606);
  const before=run.snapshot();
  assert.equal(before.owned.length,before.capacity);
  for(const m of MINERALS) {
    const preview=run.previewFocus(m.id);
    assert.ok(Math.abs(preview.reduce((n,o)=>n+o.chance,0)-1)<1e-12);
    assert.equal(preview.find(o=>o.id===m.id).chance,m.weight*2/(10+m.weight));
  }
  assert.deepEqual(run.snapshot(),before);
  const preview=run.previewFocus("malachite");
  assert.ok(run.focusVein("malachite"));
  assert.equal(run.focusVein("pyrite"),false);
  const after=run.snapshot();
  assert.equal(after.cash,396);
  assert.equal(after.focusCost,null);
  assert.equal(after.stageRevenue,before.stageRevenue);
  assert.deepEqual(after.owned,before.owned);
  assert.deepEqual(after.minerals,preview);
  assert.deepEqual(after.offers.map(o=>o.id),before.offers.map(o=>o.id));
  const result=operate(run);
  assert.equal(result.purchases.at(-1).cost,6000);
  assert.equal(result.events.filter(e=>e.type==="crack").at(-1).mineral,"malachite");
  assert.equal(operate(ready(606)).events.filter(e=>e.type==="crack").at(-1).mineral,"calcite");
});

test("같은 광맥 설비와 중첩된다. 설비 교체와 리롤로 계약이 사라지지 않는다",()=>{
  const run=ready(67);
  assert.ok(run.focusVein("calcite"));
  const weight=()=>run.snapshot().minerals.find(m=>m.id==="calcite").weight;
  assert.equal(weight(),16);
  const preview=run.previewSwap("malachite-vein","calcite-vein");
  assert.ok(run.buy("malachite-vein","calcite-vein"));
  assert.deepEqual(run.snapshot().minerals,preview);
  assert.equal(weight(),8);
  assert.ok(run.rerollShop());
  assert.equal(weight(),8);
  assert.equal(run.focusVein("pyrite"),false);
});

test("계약은 추가 증강 뒤에도 유지되고 일반 마감과 조기 제출 시 모두 끝난다",()=>{
  for (const early of [true,false]) {
    const run=ready(606);
    assert.ok(run.focusVein("malachite"));
    for(let i=0;i<3;i++) {
      operate(run);
      choose(run);
      assert.equal(run.snapshot().focus,"malachite");
      assert.equal(run.snapshot().focusCost,null);
    }
    if (early) assert.ok(run.submitEarly());
    else operate(run);
    assert.equal(run.snapshot().phase,"reward");
    assert.equal(run.snapshot().focus,null);
    choose(run);
    assert.equal(run.snapshot().round,4);
    assert.equal(run.snapshot().minerals.find(m=>m.id==="malachite").weight,3);
    assert.ok(run.snapshot().focusCost>=28000);
  }
});
