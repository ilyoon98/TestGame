"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {AUGMENTS, EQUIPMENT, OreSortingRun} = require("../game");
const {processBatch} = require("../batch");
const {ConveyorTimeline} = require("../conveyor");
const pile = (n,id="calcite") => Array(n).fill(id);
function batch(ores, ids, turn=1, carry=0) {
  const items=ids.map(id=>[...AUGMENTS,...EQUIPMENT].find(a=>a.id===id));
  const b=processBatch(ores,items,turn,()=>.95,{carry});
  assert.equal(b.revenue,Object.values(b.bins).reduce((s,v)=>s+v.revenue,0));
  assert.equal(b.revenue,b.events.reduce((s,e)=>s+(e.price??0),0));
  for (const [id,bin] of Object.entries(b.bins)) {
    assert.equal(bin.count,b.contributions[id].reduce((s,e)=>s+e.supplied,0));
  }
  return b;
}
test("증설은 설비만 복제하고 무한 생산 라인이 열네 번째 방해석에서 다시 프레스를 작동한다",()=>{
  const base=["expansion","scrap-press","calcite-polisher","mass","white","whiteout"];
  const a=batch(pile(4),base);
  assert.equal(a.bins.calcite.count,13);
  assert.equal(a.bins.calcite.revenue,13*3*50*32);
  assert.equal(batch(pile(5),base).bins.calcite.count,14);
  const repeat=batch(pile(5),[...base,"factory"]);
  assert.equal(repeat.bins.calcite.count,23);
  assert.equal(repeat.jackpots,1);
  const cap=batch(pile(10),[...base,"factory","calcite-press"]);
  assert.equal(cap.bins.calcite.revenue,999*3*50*64);
  const line=new ConveyorTimeline(cap.events);
  assert.ok(line.playbackTick(60*18)>=line.endTick);
  assert.ok(line.cues.every(c=>Number.isFinite(c.tick)));
});
test("공작석은 원석을 소모하지 않고 이월된다. 영원한 성장이 배양을 대체하고 스테이지 전환 때 한 번만 반감",()=>{
  assert.equal(batch(pile(9,"malachite"),["culture"]).nextCarry,4);
  const b=batch(pile(10),["evergreen","culture","overgrowth"],4,9);
  assert.equal(b.bins.malachite.count,13);
  assert.equal(b.rawCounts.malachite,0);
  assert.equal(b.nextCarry,6);
  assert.equal(b.events.filter(e=>e.type==="crack").length,10);
  assert.equal(batch(pile(10),["evergreen","overgrowth"],5,b.nextCarry).bins.malachite.count,9);
});

test("이월 및 이월로 생긴 추가 납품은 프레스 발사 없이 첫 파쇄 전에 도착한다",()=>{
  const b=batch(pile(10),["evergreen","overgrowth","greenhouse","reaction","bonus"],2,96);
  const line=new ConveyorTimeline(b.events);
  assert.equal(line.rockCount,10);
  const stock=line.cues.filter(c=>c.event.fromCarry);
  assert.ok(stock.length>96);
  assert.ok(stock.every(c=>c.kind==="sale" && c.tick<line.crackTick(1)));
  assert.ok(line.frame(stock[0].tick).stock);
  assert.ok(!line.frame(line.crackTick(1)).stock);
  assert.ok(line.cues.every(c=>Number.isFinite(c.tick)));
  assert.deepEqual(line.cues.filter(c=>c.kind==="sale").map(c=>c.event),b.events.filter(e=>e.type==="sale"));
  assert.ok(b.recycled>0);
});

test("이월로 999개를 채운 턴은 가짜 원석이나 피스톤 동작 없이 정산한다",()=>{
  const b=batch(pile(10),["evergreen","overgrowth","greenhouse","mass","cascade"],20,969);
  const line=new ConveyorTimeline(b.events);
  assert.equal(b.bins.malachite.count,999);
  assert.equal(b.bins.malachite.revenue,999*5*50*2);
  assert.equal(b.nextCarry,499);
  assert.equal(line.rockCount,0);
  assert.equal(b.rawCounts.calcite,0);
  assert.equal(line.cues.length,1000);
  assert.ok(line.cues.every(c=>c.kind==="sale" && Number.isFinite(c.tick)));
  assert.ok(line.endTick < 60*6);
  assert.ok(line.endTick-line.cues.at(-1).tick>=90);
  for(let tick=0;tick<=line.endTick;tick++){
    const frame=line.frame(line.playbackTick(tick));
    assert.equal(frame.travel,0);
    assert.equal(frame.piston,0);
    assert.equal(frame.kick,0);
  }
});
test("같은 시드에서 이월과 과잉 번식은 가동과 정산마다 한 번만 적용된다",()=>{
  const r=new OreSortingRun(1416);
  assert.ok(r.chooseAugment("evergreen"));
  r.startSorting(); r.settle(); r.advance();
  assert.equal(r.snapshot().carry,5);
  assert.ok(r.chooseAugment("overgrowth"));
  r.startSorting();
  assert.equal(r.snapshot().carry,5);
  assert.equal(r.settle().bins.malachite.count,12);
  assert.equal(r.settle(),null);
  assert.equal(r.snapshot().carry,12);
});
test("열 번째 황철석 룰렛 ×512와 희소 가치 ×10은 복제에도 적용되고 재투입으로 바뀌지 않는다",()=>{
  const ores=[...pile(9),"pyrite"];
  const ids=["roulette","appraisal","scarcity","pyrite-scale"];
  const b=batch(ores,ids,9);
  assert.equal(b.bins.pyrite.revenue,368640);
  assert.equal(batch(ores,ids,8).bins.pyrite.revenue, (20+12+9*10)*512*10);
  assert.deepEqual(b.events.filter(e=>e.type==="crack").map(e=>e.roulette),[2,4,8,16,32,64,128,256,512,512]);
  const extra=batch(ores,[...ids,"gold","rush","recovery"],9);
  assert.equal(extra.bins.pyrite.count,5);
  assert.equal(extra.bins.pyrite.revenue,5*72*3*512*10);
  const two=batch(["pyrite",...pile(8),"pyrite"],ids,9);
  assert.equal(two.bins.pyrite.revenue,2*(27+40));
});
test("등가 교환으로 얻은 황철석은 룰렛이나 희소 가치를 발동하지 않는다",()=>{
  const b=batch(pile(20),["exchange","roulette","scarcity"]);
  assert.equal(b.bins.pyrite.count,2);
  assert.equal(b.bins.calcite.count,20);
  assert.equal(b.bins.pyrite.revenue,40);
  assert.equal(batch(pile(20),["exchange","roulette","scarcity"],9).bins.pyrite.revenue,30);
  assert.equal(b.events.filter(e=>e.type==="crack").at(-1).roulette,0);
});
test("연쇄 반응은 다른 통의 잭팟을 열고 대연쇄는 최종 매출에 한 번만 곱한다",()=>{
  const ores=[...pile(10),...pile(8,"pyrite"),...pile(6,"malachite"),...pile(4,"amethyst")];
  const b=batch(ores,["reaction","cascade"]);
  assert.equal(b.jackpots,4);
  for(const [id,bin] of Object.entries(b.bins)){
    assert.equal(bin.count,b.rawCounts[id]+6);
    assert.equal(bin.multiplier,50*16);
  }
  assert.equal(b.bonuses.length,4);
  const early=batch(pile(8),["early","reaction","cascade"]);
  assert.equal(early.bins.pyrite.count,2);
  assert.equal(early.bins.pyrite.multiplier,2);
});

test("이월 수량과 재이월은 그대로 두고 한계 돌파만 11개부터 이월 +2, 신규 +10",()=>{
  for (const grower of ["culture","evergreen"]) {
    const ores=pile(3,"malachite");
    const regular=batch(ores,[grower],4,12);
    const limited=batch(ores,[grower,"limit"],4,12);
    assert.deepEqual(limited.contributions,regular.contributions);
    assert.equal(limited.nextCarry,regular.nextCarry);
    assert.equal(limited.bins.malachite.count,15);
    assert.equal(regular.bins.malachite.multiplier,50);
    assert.equal(limited.bins.malachite.multiplier,50+2*2+3*10);
    assert.equal(limited.jackpots,1);
  }
  const growth=batch([],["evergreen","limit","overgrowth"],1,10);
  assert.equal(growth.bins.malachite.count,15);
  // First ten contain seven carried stones and three from overgrowth.
  assert.equal(growth.bins.malachite.multiplier,50+3*2+2*10);
});

test("배율 공유는 가장 큰 통 대신 실제 최고 수량 배율을 공유하며 더블 잭팟은 중복 계산하지 않는다",()=>{
  const ids=["evergreen","limit","share"];
  const a=batch(pile(13),ids,1,20);
  assert.equal(a.largestBatch,20);
  assert.equal(a.bins.malachite.multiplier,80);
  assert.equal(a.bins.calcite.multiplier,80);
  const b=batch(pile(11),[...ids,"double"],1,20);
  assert.equal(b.bins.malachite.multiplier,70*4);
  assert.equal(b.bins.calcite.multiplier,70*2);
});

test("황철석 초반 지원은 8턴까지 적용되고 9턴에 확률 변화 없이 끝난다",()=>{
  const run=new OreSortingRun(483);
  for(let t=1;t<=9;t++) {
    if(run.snapshot().picks.length) assert.ok(run.chooseAugment(run.snapshot().picks[0].id));
    const s=run.snapshot();
    const pyrite=s.minerals.find(m=>m.id==="pyrite");
    const price=(t<=8?20:15)+(s.training.pyrite||0)+(s.augments.some(a=>a.id==="fund")?2:0);
    assert.equal(pyrite.base,price*(s.augments.some(a=>a.id==="royal")?3:1));
    for(const item of s.offers.filter(o=>o.preview)) {
      assert.equal(item.preview.find(m=>m.id==="pyrite").base,pyrite.base);
    }
    run.startSorting(); run.settle(); run.advance();
  }
  const ores=["pyrite",...pile(9)];
  assert.equal(batch(ores,["appraisal","royal"],8).bins.pyrite.price,20*3+90);
  assert.equal(batch(ores,["appraisal","royal"],9).bins.pyrite.price,15*3+45);
});
