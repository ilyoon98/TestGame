"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OreSortingRun, AUGMENTS, EQUIPMENT, PROCESSES } = require("../game");
const { processBatch } = require("../batch");
const { ConveyorTimeline } = require("../conveyor");

const catalog = [...AUGMENTS, ...EQUIPMENT, ...Object.values(PROCESSES)];
const lot = (size, mineral = "calcite") => Array(size).fill(mineral);
function batch(ores, ids, context = {}, turn = 1) {
  const items = ids.map(id => catalog.find(item => item.id === id));
  const result = processBatch(ores, items, turn, () => .9, context);
  assert.equal(result.revenue, Object.values(result.bins).reduce((a,b) => a + b.revenue, 0));
  assert.equal(result.revenue, result.events.reduce((a,b) => a + (b.price || 0), 0));
  return result;
}

test("가공 실험의 네 시드에서 기본 판매와 특수 가공 매출을 재현한다", () => {
  const guide = require("node:fs").readFileSync(require("node:path").join(__dirname,"playtest.html"),"utf8");
  const cards = [...guide.matchAll(/<article>([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length,4);
  for (const [,card] of cards) {
    const seed = Number(card.match(/\?seed=(\d+)/)[1]);
    const slot = Number(card.match(/상점 → <kbd>(\d)<\/kbd>/)[1]);
    const totals = [false,true].map(enabled => {
      const run = new OreSortingRun(seed);
      const pick = run.snapshot().picks[0];
      assert.ok(card.includes(pick.name));
      assert.ok(run.chooseAugment(pick.id));
      const item = run.snapshot().offers[slot-1];
      assert.ok(card.includes(item.name));
      assert.ok(card.includes(PROCESSES[item.id].name));
      assert.ok(run.buy(item.id));
      assert.ok(run.configureBin(item.id,enabled));
      assert.ok(run.startSorting());
      return run.settle().revenue.toLocaleString("ko-KR");
    });
    assert.ok(card.includes(`기본 ${totals[0]}원 → 가공 ${totals[1]}원`), `시드 ${seed}`);
  }
});

test("정량 납품은 마지막 복제까지 끝난 뒤 정확히 10개면 한 번 발동", () => {
  const items = ["white", "precision", "double", "early"];
  const b = batch(lot(7), items);
  assert.equal(b.bins.calcite.revenue, 10 * 3 * 50 * 2 * 24);
  assert.equal(b.bonuses.length, 1);
  assert.equal(b.bonuses[0].sourceId, "precision");
  assert.equal(b.bins.calcite.count, 10);
  assert.equal(b.activations, batch(lot(7), items.filter(i=>i!=="precision")).activations);
  assert.equal(batch(lot(8), items).bonuses[0].factor, 3);
  assert.equal(batch(lot(9), ["precision","early"]).bonuses[0].factor, 3);
  assert.equal(batch(lot(9), ["precision","last"]).bonuses[0].factor, 3);
  assert.equal(batch(lot(8), ["precision","early"]).bonuses.length, 0);
  assert.equal(batch(lot(9), items).bonuses.length, 0);
  const timeline = new ConveyorTimeline(b.events);
  assert.ok(timeline.cues.some(cue => cue.event?.adjustment && cue.event.factor === 24));
});

test("제철 출하는 이월을 포함한 6~12개 구간에만 적용하고 이월 산식은 보존", () => {
  for (const count of [5,6,12,13]) {
    const b = batch(lot(4,"malachite"), ["fresh","evergreen"], {carry:count-4}, 4);
    assert.equal(b.bins.malachite.count, count);
    assert.equal(b.bonuses[0]?.factor ?? 1, count>=6 && count<=12 ? 5 : 1);
    assert.equal(b.nextCarry, Math.floor(count/2));
  }
});

test("결정 절단은 자수정 자동 재투입만 멈추며 직접 복제와 끝의 잔향은 유지", () => {
  for (const n of [2,3,5,6,8,9,10]) {
    const b = batch(lot(n,"amethyst"), ["engine","perfect","facet"]);
    assert.equal(b.recycled,0);
    assert.equal(b.bonuses[0]?.factor ?? 1, n < 3 ? 1 : n < 6 ? 2 : 4);
  }
  const b = batch(lot(10,"amethyst"), ["engine","facet","twin-crusher","echo","resonator"]);
  assert.equal(b.recycled,3);
  assert.equal(b.bins.amethyst.count,20);
  assert.equal(b.bonuses[0].factor,4);
});

test("금괴 주조는 복제·재투입으로 발동하지 않고 두 번째 기본 황철석에서 딱 4개 추가", () => {
  const singles = batch([...lot(9),"pyrite"], ["casting","gold","rush","echo","scarcity"]);
  assert.ok(!singles.contributions.pyrite.some(c=>c.sourceId==="casting"));
  assert.equal(singles.bonuses[0].factor,10);
  const b = batch(["pyrite","pyrite","pyrite",...lot(7)], ["casting","gold","rush","scarcity"]);
  assert.deepEqual(b.contributions.pyrite.find(c=>c.sourceId==="casting"), {sourceId:"casting",supplied:4});
  assert.equal(b.bins.pyrite.count,11);
  assert.equal(b.bonuses.length,0);
  const sales = b.events.filter(e=>e.sourceId==="casting");
  assert.ok(sales.every(e=>e.source==="금괴 주조"));
  assert.deepEqual(sales.map(e=>e.supplied), [1,2,3,4]);
});

function opening(seed, id) {
  const run = new OreSortingRun(seed);
  assert.ok(run.chooseAugment(run.snapshot().picks[0].id));
  assert.ok(run.buy(id));
  return run;
}
test("전용 통 설정은 구매 후 준비 중에만 무료이며 기본 복구 시 시드와 매출이 일치", () => {
  const id="amethyst-bin";
  const run = opening(219,id);
  const other = opening(219,id);
  const before = run.snapshot();
  assert.ok(before.refeed);
  assert.equal(run.binOptions("calcite-bin"),null);
  assert.equal(run.configureBin("calcite-bin",true),false);
  assert.equal(run.configureBin(id,1),false);
  assert.equal(run.configureBin(id,true),true);
  assert.equal(run.snapshot().refeed,null);
  assert.equal(run.snapshot().cash,before.cash);
  assert.equal(run.snapshot().owned[0].id,id);
  assert.equal(run.snapshot().specialBins[0],id);
  assert.throws(()=>run.snapshot().specialBins.pop(),TypeError);
  assert.equal(run.configureBin(id,false),true);
  assert.deepEqual(run.snapshot(),before);
  assert.deepEqual(run.startSorting(),other.startSorting());
  assert.equal(run.configureBin(id,true),false);
  assert.equal(run.binOptions(id),null);
  assert.deepEqual(run.settle(),other.settle());
  assert.equal(run.configureBin(id,true),false);
  run.advance();
  assert.equal(run.configureBin(id,true),false);
});

test("가격 미리보기는 황금 시대를 반영하고 이미 정산된 통의 상태는 다음 턴 설정과 독립", () => {
  const id="calcite-bin";
  const run=opening(5279,id);
  assert.deepEqual(run.binOptions(id).map(o=>o.base),[18,9]);
  run.configureBin(id,true);
  assert.deepEqual(run.binOptions(id).map(o=>o.active),[false,true]);
  run.startSorting();
  const result=run.settle();
  run.advance();
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.equal(run.binOptions(id)[1].active,true);
  run.configureBin(id,false);
  assert.deepEqual(result.specialBins,[id]);
  assert.deepEqual(run.snapshot().history[0].specialBins,[id]);
});

function fullLine(seed, turn) {
  const run=opening(seed,"calcite-bin");
  run.configureBin("calcite-bin",true);
  for(let t=1;t<turn;t++) {
    run.startSorting();
    run.settle();
    run.advance();
    if (run.snapshot().phase==="reward") break;
    if (run.snapshot().picks.length) run.chooseAugment(run.snapshot().picks[0].id);
    for (const item of run.snapshot().offers) if (!item.slots) run.buy(item.id);
  }
  return run;
}
test("소각 후 교체한 설비는 미리보기와 일치하며 가공도 함께 해제", () => {
  const run=fullLine(1,2);
  const s=run.snapshot();
  const item=s.offers.find(o=>!o.slots && !o.sold && o.cost<=s.cash);
  assert.ok(item.needsSwap);
  const preview=run.previewSwap(item.id,"calcite-bin");
  assert.ok(run.buy(item.id,"calcite-bin"));
  assert.deepEqual(run.snapshot().minerals,preview);
  assert.deepEqual(run.snapshot().specialBins,[]);
  assert.equal(run.configureBin("calcite-bin",true),false);
});
test("이중 승인에서 소각한 통의 설정만 사라진다", () => {
  const run=fullLine(1689,5);
  assert.equal(run.snapshot().dualDrops,2);
  assert.equal(run.chooseAugment("dual",["calcite-bin"]),false);
  assert.deepEqual(run.snapshot().specialBins,["calcite-bin"]);
  assert.ok(run.chooseAugment("dual",["calcite-bin","pyrite-press"]));
  assert.deepEqual(run.snapshot().specialBins,[]);
});
