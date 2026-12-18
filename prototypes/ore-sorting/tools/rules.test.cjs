"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OreSortingRun, MINERALS, AUGMENTS, EQUIPMENT, stageGoal } = require("../game");
const { processBatch, profile, draw } = require("../batch");
const { ConveyorTimeline } = require("../conveyor");

function batch(ores, ...ids) {
  const items = ids.map(id => [...AUGMENTS, ...EQUIPMENT].find(item => item.id === id));
  const b = processBatch(ores, items, 1, () => .99);
  assert.equal(b.revenue, Object.values(b.bins).reduce((a, bin) => a + bin.revenue, 0));
  assert.equal(b.revenue, b.events.reduce((a, event) => a + (event.price ?? 0), 0));
  return b;
}
const lot = (n, mineral = "calcite") => Array(n).fill(mineral);
test("기본 확률과 가격, 전용 통 없이도 네 광물 모두 판매", () => {
  const { minerals } = profile([]);
  assert.deepEqual(minerals.map(m => m.base), [3,5,8,20]);
  assert.deepEqual(profile([],{},9).minerals.map(m=>m.base), [3,5,8,15]);
  const rolls = Array.from({length:100}, (_, i) => draw((i + .5) / 100, minerals));
  assert.deepEqual(MINERALS.map(m => rolls.filter(id => id === m.id).length), [40,30,20,10]);
  assert.equal(batch(MINERALS.map(m => m.id)).revenue, 36);
  assert.equal(processBatch(MINERALS.map(m=>m.id),[],9,()=>.99).revenue,31);
});
test("광맥과 증강이 겹쳐도 전체 가중치로 다시 나누고 구매 미리보기와 일치", () => {
  const vein = id => EQUIPMENT.find(item => item.id === id + "-vein");
  const { minerals } = profile([vein("calcite"), vein("malachite"), AUGMENTS.find(a => a.id === "green")]);
  assert.deepEqual(minerals.map(m => m.chance), [8/23, 12/23, 2/23, 1/23]);
  const run = new OreSortingRun(4);
  run.chooseAugment(run.snapshot().picks[0].id);
  const before = run.snapshot();
  const offer = before.offers.find(item => item.id === "malachite-vein");
  assert.deepEqual(offer.preview.map(m => m.chance), [4/13, 6/13, 2/13, 1/13]);
  assert.ok(run.buy(offer.id));
  const after = run.snapshot();
  assert.deepEqual(after.minerals, offer.preview);
  assert.equal(after.offers.find(item => item.id === offer.id).preview, null);
  assert.deepEqual(after.offers.find(item => item.id === "calcite-vein").preview.map(m => m.chance),
    [8/17, 6/17, 2/17, 1/17]);
});
test("순서와 무관한 수량 배율, 10개 한 번만 잭팟, 초과분도 판매", () => {
  const ores=["pyrite", "amethyst", "pyrite", "pyrite"];
  assert.equal(batch(ores).bins.pyrite.revenue, 90);
  assert.equal(processBatch(ores,[],9,()=>.99).bins.pyrite.revenue,67);
  for (const [n, factor] of [1,1,1.5,2,3,5,8,12,20,50,50,50].entries()) {
    const b = batch(lot(n + 1));
    assert.equal(b.revenue, Math.floor(3 * (n + 1) * factor));
    assert.equal(b.jackpots, Number(n >= 9));
  }
  assert.equal(batch(lot(20)).revenue, 3000);
});
test("조기 달성, 한계 돌파, 초과분만 3배, 더블 잭팟 상한, 보너스와 공유", () => {
  assert.equal(batch(lot(8), "early").revenue, 1200);
  assert.equal(batch(lot(11), "limit").revenue, 1980);
  assert.equal(batch(lot(11), "overflow").revenue, 1950);
  assert.equal(batch(lot(40), "double").revenue, 48000);
  assert.equal(batch(lot(10), "bonus").recycled, 5);
  assert.equal(batch(["pyrite", ...lot(10)], "share").bins.pyrite.revenue, 1000);
  assert.equal(processBatch(["pyrite", ...lot(10)],AUGMENTS.filter(a=>a.id==="share"),9,()=>.99).bins.pyrite.revenue,750);
});
test("완전 결정화로 공명 장치와 분쇄기의 무한 재투입은 999에서 마감", () => {
  const input = [...lot(3,"amethyst"), ...lot(7)];
  assert.equal(batch(input, "engine", "twin-crusher").capped, false);
  const b = batch(input, "engine", "twin-crusher", "resonator", "perfect");
  assert.equal(b.capped, true);
  assert.equal(b.bins.amethyst.count, 999);
  assert.equal(b.bins.amethyst.revenue, 399600);
  const line = new ConveyorTimeline(b.events);
  assert.ok(line.cues.at(-1).event.capped);
  assert.ok(line.endTick - line.cues.at(-1).tick >= 90);
  assert.ok(line.playbackTick(60 * 18) >= line.endTick);
  assert.ok(line.cues.every(cue => Number.isFinite(cue.tick)));
});
test("세 증강이 동일 등급, 무료 개별 교체, 중복 구매 및 가동 중 구매 차단", () => {
  for (let seed = 0; seed < 24; seed++) {
    const run = new OreSortingRun(seed);
    const { picks, cash } = run.snapshot();
    const seen = new Set(picks.map(p => p.id));
    for (let i = 0; i < 3; i++) {
      assert.ok(run.rerollAugment(i));
      assert.ok(!run.rerollAugment(i));
      const pick = run.snapshot().picks[i];
      assert.equal(pick.tier,picks[0].tier);
      seen.add(pick.id);
    }
    assert.equal(seen.size,6);
    run.chooseAugment(run.snapshot().picks[0].id);
    assert.equal(run.snapshot().cash,cash);
    const free = run.snapshot().augments.some(a => a.id === "coupon");
    assert.ok(run.rerollShop());
    assert.equal(run.snapshot().cash,cash - (free ? 0 : 5));
    const item = run.snapshot().offers.find(o => o.cost <= cash - 5);
    if (item) {
      assert.ok(run.buy(item.id));
      assert.ok(!run.buy(item.id));
    }
    run.startSorting();
    assert.ok(!run.buy(run.snapshot().offers[0].id));
    assert.ok(!run.rerollShop());
    assert.ok(!run.startSorting());
    run.settle();
    assert.ok(!run.settle());
    run.advance();
    run.chooseAugment(run.snapshot().picks[0].id);
    const acquiredCoupon = !free && run.snapshot().augments.some(a => a.id === "coupon");
    assert.equal(run.snapshot().shopRerollCost, acquiredCoupon ? 0 : 5);
  }
});
test("시드 347 첫 잭팟 재현, 4턴 차감, 전설 보상, 5단계 완주 및 무한 모드", () => {
  // The 60-card pool changed the offer, but not the ore sequence or chain payouts.
  const opening = new OreSortingRun(347);
  opening.chooseAugment(opening.snapshot().picks[0].id);
  assert.equal(opening.snapshot().offers[0].id, "recovery");
  assert.ok(opening.buy("recovery"));
  opening.startSorting();
  const first = opening.settle();
  assert.equal(first.recycled, 1);
  const raw = first.events.filter(e=>e.type==="crack" && e.returnSource==null).map(e=>e.mineral);
  assert.equal(batch(raw, "chain").revenue, 4090);
  assert.equal(batch(raw, "chain", "recovery").revenue, 4288);
  const run = new OreSortingRun(483);
  for (let turn = 1; turn <= 20; turn++) {
    if (run.snapshot().picks.length) run.chooseAugment(run.snapshot().picks[0].id);
    const s = run.snapshot();
    assert.equal(s.turn, turn);
    run.startSorting();
    run.settle();
    const cash = run.snapshot().cash;
    run.advance();
    if (turn % 4 === 0) assert.equal(run.snapshot().cash, cash - stageGoal(turn / 4));
    if (turn === 4) assert.ok(run.snapshot().picks.every(p => p.tier === "legendary"));
  }
  assert.equal(run.snapshot().phase, "complete");
  assert.ok(run.continueEndless());
  assert.ok(!run.continueEndless());
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.equal(run.snapshot().round, 6);
  assert.equal(run.snapshot().goal, 1500000);
  assert.equal(run.snapshot().stageRevenue, 0);
  assert.equal(run.snapshot().submittable, 0);
});
test("이월 잔액은 구매에 남지만 다음 단계 매출은 0부터 한 번씩 쌓인다", () => {
  const run = new OreSortingRun(196);
  assert.ok(run.chooseAugment("vacancy"));
  assert.ok(run.buy("calcite-bin"));
  assert.ok(run.configureBin("calcite-bin",true));
  let earned=0;
  for(let t=1;t<=4;t++){
    const s=run.snapshot();
    if(s.picks.length)assert.ok(run.chooseAugment(s.picks[0].id));
    run.startSorting();
    assert.equal(run.snapshot().stageRevenue,earned);
    earned+=run.settle().revenue;
    assert.equal(run.settle(),null);
    assert.equal(run.snapshot().stageRevenue,earned);
    run.advance();
  }
  const paid=run.snapshot();
  assert.equal(paid.cash,26+earned-3000);
  assert.ok(paid.cash>=stageGoal(2));
  assert.ok(run.chooseAugment(paid.picks[0].id));
  assert.equal(run.snapshot().submittable,0);
  assert.equal(run.snapshot().stageRevenue,0);
  const offer=run.snapshot().offers[0];
  assert.ok(run.buy(offer.id));
  assert.equal(run.snapshot().cash,paid.cash-offer.cost);
  run.startSorting();
  const batch=run.settle();
  assert.equal(run.snapshot().submittable,batch.revenue);
});
test("잔액이 충분해도 이번 단계에서 부족한 매출을 이전 돈으로 채울 수 없다", () => {
  const run=new OreSortingRun(1015);
  for(let i=1;i<=12;i++){
    const s=run.snapshot();
    if(s.picks.length) assert.ok(run.chooseAugment(s.picks[0].id));
    assert.ok(run.startSorting());
    run.settle();
    const before=run.snapshot();
    run.advance();
    if(i===12){
      assert.ok(before.cash>=before.goal);
      assert.equal(before.stageRevenue,45040);
      assert.equal(run.snapshot().phase,"failed");
      assert.equal(run.snapshot().cash,before.cash);
      assert.deepEqual(run.snapshot().checkpoint,{goal:60000,missing:14960});
    }
  }
});
test("목표 매출을 채운 뒤 상점 지출은 잔액만 줄이고 제출 부족분에 반영한다",()=>{
  const run=new OreSortingRun(196);
  run.chooseAugment("vacancy");
  run.buy("calcite-bin");
  run.configureBin("calcite-bin",true);
  for(let t=1;t<=4;t++){
    const s=run.snapshot();
    if(s.picks.length)run.chooseAugment(s.picks[0].id);
    if(t===4){
      const sales=run.snapshot().stageRevenue;
      while(run.rerollShop()) { /* spend the balance */ }
      assert.equal(run.snapshot().stageRevenue,sales);
      assert.ok(run.snapshot().submittable<stageGoal(1));
    }
    run.startSorting();run.settle();run.advance();
  }
  const end=run.snapshot();
  assert.equal(end.phase,"failed");
  assert.ok(end.stageRevenue>=end.goal);
  assert.equal(end.checkpoint.missing,end.goal-end.cash);
});
test("이전 첫 목표를 넘겨도 3,000원에 못 미치면 첫 마감에서 종료한다", () => {
  const run = new OreSortingRun(87);
  for (let turn=1;turn<=4;turn++) {
    const s=run.snapshot();
    if(s.picks.length) assert.ok(run.chooseAugment(s.picks[0].id));
    run.startSorting();run.settle();run.advance();
  }
  assert.equal(run.snapshot().phase,"failed");
  assert.equal(run.snapshot().cash,908);
  assert.equal(run.snapshot().stageRevenue,848);
  assert.deepEqual(run.snapshot().checkpoint,{goal:3000,missing:2152});
});
test("목표 미달이면 잔액을 차감하지 않고 종료", () => {
  const r = new OreSortingRun(4);
  for (let i = 0; i < 20; i++) {
    const s = r.snapshot();
    if (s.phase === "failed") break;
    if (s.picks.length) r.chooseAugment(s.picks[0].id);
    while (r.rerollShop()) { /* spend down */ }
    r.startSorting();
    r.settle();
    r.advance();
  }
  const end = r.snapshot();
  assert.equal(end.phase,"failed");
  assert.equal(end.goal - end.cash, end.checkpoint.missing);
});
