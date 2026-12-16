"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {OreSortingRun, SLOT_KIT, RULES} = require("../game");

function ready(seed, turn) {
  const r = new OreSortingRun(seed);
  for (let t=1;t<=turn;t++) {
    const s = r.snapshot();
    if (s.picks.length) assert.ok(r.chooseAugment(s.picks[0].id));
    if (t < turn) { r.startSorting(); r.settle(); r.advance(); }
  }
  assert.equal(r.snapshot().phase,"ready");
  return r;
}
function findKit(r) {
  for (let i=0;i<50;i++) {
    const kit = r.snapshot().offers.find(o=>o.id===SLOT_KIT.id);
    if (kit) return kit;
    assert.ok(r.rerollShop());
  }
  assert.fail("장착대 미등장");
}
test("두 경로의 구매 순서와 무관하게 8칸, 증강과 장착대는 칸을 차지하지 않음",()=>{
  for (const kitFirst of [false,true]) {
    const r=ready(251,12);
    const kit=findKit(r);
    const cash=r.snapshot().cash;
    const average=r.snapshot().history.slice(-4).reduce((sum,b)=>sum+b.revenue,0)/4;
    const prices=RULES.expansionFloors.map((floor,i)=>Math.max(floor,Math.ceil(average*RULES.expansionRates[i]/100)));
    const total=prices.reduce((a,b)=>a+b);
    assert.ok(cash >= total + kit.cost);
    if (kitFirst) assert.ok(r.buy(kit.id));
    for (const cost of prices) {
      assert.equal(r.snapshot().expansionCost,cost);
      assert.ok(r.expandSlots());
    }
    assert.equal(r.snapshot().expansionCost,null);
    assert.ok(!r.expandSlots());
    if (!kitFirst) assert.ok(r.buy(kit.id));
    assert.ok(!r.buy(kit.id));
    const s=r.snapshot();
    assert.equal(s.capacity,8);
    assert.equal(s.owned.length,0);
    assert.equal(s.cash,cash-total-kit.cost);
    assert.ok(s.offers.find(o=>o.slots).sold);
    for(let t=0;t<3;t++) {
      if(r.snapshot().picks.length)r.chooseAugment(r.snapshot().picks[0].id);
      assert.equal(r.snapshot().phase,"ready");
      assert.ok(!r.snapshot().offers.some(o=>o.slots&&!o.sold));
      r.startSorting();r.settle();r.advance();
      assert.equal(r.snapshot().capacity,8);
    }
  }
});
test("4칸 만석에서 교체 미리보기·잘못된 요청은 무손실, 소각한 설비는 이번 턴 재등장 금지",()=>{
  const r=ready(631,2);
  const [old,b,c,d,next]=r.snapshot().offers;
  for(const o of [old,b,c,d])assert.ok(r.buy(o.id));
  const s=r.snapshot();
  assert.ok(s.offers[4].needsSwap);
  assert.ok(!r.buy(next.id));
  assert.ok(!r.buy(next.id,"not-installed"));
  const preview=r.previewSwap(next.id,old.id);
  assert.deepEqual(r.snapshot(),s);
  assert.ok(r.buy(next.id,old.id));
  const after=r.snapshot();
  assert.deepEqual(after.minerals,preview);
  assert.equal(after.owned.length,4);
  assert.equal(after.cash,s.cash-next.cost);
  assert.ok(after.offers[0].sold);
  assert.ok(!r.buy(old.id,next.id));
  for(let i=0;i<7;i++) {
    assert.ok(r.rerollShop());
    assert.ok(!r.snapshot().offers.some(o=>o.id===old.id));
  }
  assert.ok(r.buy(SLOT_KIT.id));
  assert.equal(r.snapshot().capacity,5);
  assert.equal(r.snapshot().owned.length,4);
  assert.ok(r.expandSlots());
  assert.equal(r.snapshot().capacity,6);
  r.startSorting();
  assert.ok(!r.expandSlots());
  r.settle();r.advance();
  assert.ok(r.snapshot().offers.every(o=>o.cost===2*require("../catalog").EQUIPMENT.find(e=>e.id===o.id).cost));
});
test("확장 비용 부족, 가동 중, 중복 요청 보호 및 새 판 초기화",()=>{
  const r=ready(347,1);
  const start=r.snapshot();
  assert.equal(start.capacity,4);
  assert.ok(!r.expandSlots());
  assert.deepEqual(r.snapshot(),start);
  r.startSorting();r.settle();r.advance();
  assert.ok(!r.expandSlots());
  r.chooseAugment(r.snapshot().picks[0].id);
  const kit=findKit(r);
  r.startSorting();
  assert.ok(!r.buy(kit.id));
  assert.ok(!r.expandSlots());
  assert.deepEqual(ready(347,1).snapshot(),start);
});
