"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {OreSortingRun,AUGMENTS,EQUIPMENT,stageGoal,slotPrice}=require("../game");
const {processBatch,profile}=require("../batch");
const {ConveyorTimeline}=require("../conveyor");
const items=(...ids)=>ids.map(id=>[...AUGMENTS,...EQUIPMENT].find(a=>a.id===id));
const ore=(n,id="calcite")=>Array(n).fill(id);
function batch(ores,ids,ctx={}) {
  const b=processBatch(ores,items(...ids),1,()=>.99,ctx);
  assert.equal(b.revenue,Object.values(b.bins).reduce((sum,x)=>sum+x.revenue,0));
  assert.equal(b.revenue,b.events.reduce((sum,x)=>sum+(x.price??0),0));
  assert.ok(new ConveyorTimeline(b.events).cues.every(c=>Number.isFinite(c.tick)));
  return b;
}
test("60종, 3종 비용 하한, 최근 네 턴 및 가속 목표",()=>{
  assert.equal(new Set(AUGMENTS.map(a=>a.id)).size,60);
  assert.equal(slotPrice(4090,400,35),1432);
  assert.equal(slotPrice(4090,80,15),614);
  assert.equal(slotPrice(0,25000,200),25000);
  assert.deepEqual([1,2,3,4,5,6,7,8,9].map(stageGoal),
    [3000,27000,60000,280000,500000,1500000,7032000,51499000,2357411000]);
  assert.equal(stageGoal(100),Number.MAX_SAFE_INTEGER);
  const r=new OreSortingRun(483);
  for(let i=0;i<10;i++){
    if(r.snapshot().picks.length)r.chooseAugment(r.snapshot().picks[0].id);
    const s=r.snapshot();
    assert.equal(s.average,s.history.slice(-4).reduce((sum,b)=>sum+b.revenue,0)/Math.max(1,Math.min(i,4)));
    assert.equal(s.expansionCost,Math.max(400,Math.ceil(s.average*35/100)));
    r.startSorting();r.settle();r.advance();
  }
});
test("빈자리 수당과 재고 털이는 각 세 개까지, 공동 시추는 기본 배열만 검사",()=>{
  const b=batch(["amethyst","pyrite"],["vacancy","clearance","drill"],{empty:5,paidRolls:7});
  assert.equal(b.bins.pyrite.count,5);
  assert.equal(b.bins.amethyst.count,5);
  assert.equal(batch(["amethyst"],["resort","drill"]).bins.pyrite.count,1);
  assert.equal(batch(ore(1),["vacancy","feeder","scrap-press"],{empty:2}).bins.calcite.count,5);
});
test("소량 할증은 최종 수량만 검사하고 역선별은 기본 원석의 단독 종류마다 딱 한 번",()=>{
  assert.equal(batch(ore(3),["small"]).revenue,39);
  assert.equal(batch(ore(4),["small"]).revenue,24);
  const b=batch([...ore(8),"malachite","amethyst"],["resort","small"]);
  assert.equal(b.recycled,2);
  assert.equal(b.bins.pyrite.revenue,120);
  const late=processBatch([...ore(8),"malachite","amethyst"],items("resort","small"),9,()=>.99);
  assert.equal(late.bins.pyrite.revenue,90);
  assert.equal(b.bins.calcite.revenue,288);
});
test("불순물 제거와 숙련공, 합동 출하의 첫 두 통 배율과 실제 잭팟 분리",()=>{
  const m=profile(items("filter","malachite-vein"),{calcite:5}).minerals;
  assert.equal(m[1].chance,6/11);
  assert.equal(m[0].base,8);
  const b=batch([...ore(5),...ore(4,"malachite"),...ore(6,"pyrite")],
    ["joint","artisan","bonus","calcite-polisher","greenhouse"]);
  assert.equal(b.trained,"calcite");
  assert.equal(b.bins.calcite.revenue+b.bins.malachite.revenue,2400);
  assert.equal(b.bins.pyrite.multiplier,5);
  assert.equal(b.jackpots,0);
  assert.equal(b.recycled,0);
});
test("교대 근무는 다음 턴 첫 세 개를 예약하고 이 세 개만으로 반복하지 않음",()=>{
  assert.equal(batch(ore(10),["shift"]).reservation,"calcite");
  assert.equal(batch(ore(10),["shift"],{reserved:3}).reservation,null);
  assert.equal(batch(ore(13),["shift"],{reserved:3}).reservation,"calcite");
  const r=new OreSortingRun(1742);
  assert.ok(r.chooseAugment("shift"));
  for(let turn=1;turn<=2;turn++){
    if(r.snapshot().picks.length)r.chooseAugment(r.snapshot().picks.find(a=>a.id!=="dual").id);
    for(const o of r.snapshot().offers)r.buy(o.id);
    r.startSorting();r.settle();r.advance();
  }
  assert.equal(r.snapshot().reservation,"calcite");
  const first=r.startSorting().filter(e=>e.type==="crack").slice(0,3);
  assert.deepEqual(first.map(e=>e.mineral),ore(3));
});
test("숙련공은 가동이 끝나야 다음 턴의 단가를 올린다",()=>{
  const r=new OreSortingRun(347);
  assert.ok(r.chooseAugment("artisan"));
  const price=()=>r.snapshot().minerals.find(m=>m.id==="amethyst").base;
  r.startSorting();
  assert.equal(price(),8);
  assert.equal(r.settle().trained,"amethyst");
  assert.equal(price(),9);
  assert.equal(r.settle(),null);
  assert.equal(price(),9);
});
test("정비 쿠폰은 라운드당 한 번, 무료 리롤은 유료 누적에서 제외",()=>{
  const r=new OreSortingRun(4);
  assert.ok(r.chooseAugment("coupon"));
  assert.equal(r.snapshot().shopRerollCost,0);
  r.rerollShop();
  assert.equal(r.snapshot().paidRolls,0);
  assert.equal(r.snapshot().cash,60);
  assert.equal(r.snapshot().shopRerollCost,5);
  r.rerollShop();
  assert.equal(r.snapshot().paidRolls,1);
  assert.equal(r.snapshot().cash,55);
  const next=new OreSortingRun(257);
  assert.ok(next.chooseAugment("coupon"));
  next.rerollShop();
  for(let i=1;i<=4;i++){
    if(next.snapshot().picks.length)next.chooseAugment(next.snapshot().picks.find(a=>a.id!=="dual").id);
    assert.equal(next.snapshot().shopRerollCost,5);
    next.startSorting();next.settle();next.advance();
  }
  next.chooseAugment(next.snapshot().picks.find(a=>a.id!=="dual").id);
  assert.equal(next.snapshot().shopRerollCost,0);
  next.rerollShop();
  assert.equal(next.snapshot().shopRerollCost,20);
});
test("대형 모터는 연결한 설비의 복제만 두 배, 한 칸을 쓰고 해제 시 복구",()=>{
  const b=batch(ore(2),["motor","calcite-press","feeder"],{motor:"calcite-press"});
  assert.equal(b.bins.calcite.count,5);
  const r=new OreSortingRun(106);
  assert.ok(r.chooseAugment("motor"));
  assert.ok(!r.connectMotor("not-owned"));
  assert.ok(r.buy("calcite-press"));
  assert.ok(r.connectMotor("calcite-press"));
  assert.equal(r.snapshot().capacity,3);
  assert.ok(r.connectMotor(null));
  assert.equal(r.snapshot().capacity,4);
});
test("이중 승인에서 소각 수량을 검증하고 두 효과를 얻음",()=>{
  const r=new OreSortingRun(502);
  for(let i=0;i<4;i++){
    if(r.snapshot().picks.length)r.chooseAugment(r.snapshot().picks[0].id);
    // Grow enough malachite to reach the same dual approval with four occupied slots.
    if(i===1) assert.ok(r.buy("greenhouse"));
    for(const o of r.snapshot().offers)if(!o.slots)r.buy(o.id);
    r.startSorting();r.settle();r.advance();
  }
  const s=r.snapshot();
  assert.equal(s.dualDrops,2);
  assert.ok(!r.chooseAugment("dual"));
  assert.ok(!r.chooseAugment("dual",[s.owned[0].id,s.owned[0].id]));
  assert.deepEqual(s,r.snapshot());
  assert.ok(r.chooseAugment("dual",s.owned.slice(0,2).map(o=>o.id)));
  assert.equal(r.snapshot().capacity,2);
  assert.equal(r.snapshot().owned.length,2);
  assert.equal(r.snapshot().cash,s.cash);
  assert.ok(["joint","engine","dual"].every(id=>r.snapshot().augments.some(a=>a.id===id)));
});
