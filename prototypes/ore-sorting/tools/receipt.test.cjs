"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {OreSortingRun, AUGMENTS, EQUIPMENT, PROCESSES} = require("../game");
const {processBatch} = require("../batch");
const {report,peak} = require("../receipt");

function check(batch) {
  const apply = (start,steps) => steps.reduce((value,s)=>{
    if (s.op === "×") return value*s.value;
    if (s.op === "+") return value+s.value;
    assert.equal(s.op,"→");
    return s.value;
  },start);
  const {rows,best}=report(batch);
  assert.equal(best.bin.revenue,Math.max(...rows.map(r=>r.bin.revenue)));
  let total=0;
  for(const {initial,extra,subtotal,bin,awards,sources} of rows) {
    assert.equal(initial+extra,bin.count);
    assert.equal(extra,sources.reduce((n,s)=>n+s.supplied,0));
    assert.equal(apply(subtotal.priceStart,subtotal.priceSteps),subtotal.price);
    assert.equal(apply(subtotal.factorStart,subtotal.factorSteps),subtotal.multiplier);
    assert.equal(Math.floor(subtotal.units*subtotal.price*subtotal.multiplier),subtotal.revenue);
    assert.equal(subtotal.revenue+awards.reduce((n,b)=>n+b.price,0),bin.revenue);
    total+=bin.revenue;
  }
  assert.equal(total,batch.revenue);
}

test("영수증은 소수점 버림 후 추가로 입금된 금액과 초과 생산을 보존",()=>{
  const items=["appraisal","scarcity","small","royal","cascade","overflow","rush","gold","white","mass","prism"]
    .map(id=>AUGMENTS.find(a=>a.id===id));
  const ores=[...Array(9).fill("calcite"),"pyrite"];
  const b=processBatch(ores,items,9,()=>.5);
  check(b);
  assert.ok(b.subtotals.calcite.units>b.subtotals.calcite.count);
  assert.equal(b.subtotals.pyrite.price+45,b.bins.pyrite.price);
  assert.equal(report(b).stage,3);
  assert.equal(report(b).turn,1);
  const fractional=processBatch(Array(3).fill("calcite"),items.filter(a=>a.id==="small"),1,()=>0);
  check(fractional);
  assert.equal(fractional.subtotals.calcite.revenue,13);
  assert.equal(fractional.revenue,39);
});

test("단가와 배율의 각 변화를 순서대로 적용하면 화면의 지급액과 일치",()=>{
  const ores=[...Array(6).fill("calcite"),...Array(3).fill("malachite"),"pyrite"];
  for (const carry of [0,2,5,8,10,15]) {
    for (const global of [[],["share"],["joint"],["share","joint"]]) {
      const ids=["evergreen","pair","royal","dust","fund","mixed-counter","calcite-bin",
        "pyrite-scale","scrap-value","artisan","limit","double","early","appraisal","cascade",...global];
      const items=ids.map(id=>[...EQUIPMENT,...AUGMENTS].find(a=>a.id===id));
      const batch=processBatch(ores,items,7,()=>0,{carry,training:{calcite:3,pyrite:5}});
      check(batch);
      assert.equal(batch.subtotals.pyrite.priceStart,20);
      assert.ok(!batch.subtotals.amethyst.factorSteps.length);
      assert.ok(batch.subtotals.calcite.priceSteps.some(s=>s.sourceId==="artisan"));
    }
  }
});

test("미발동 사유는 직전 턴에 장착한 가공으로만 확인한다",()=>{
  const mode=PROCESSES["pyrite-bin"];
  for(const count of [0,1,2,3]){
    const b=processBatch([...Array(10-count).fill("calcite"),...Array(count).fill("pyrite")],
      [mode,EQUIPMENT.find(e=>e.id==="pyrite-press")],1,()=>0);
    const result=report({...b,specialBins:["pyrite-bin"]});
    const pyrite=result.rows.find(r=>r.mineral.id==="pyrite");
    assert.equal(pyrite.missed,count<2?mode:null);
    check(b);
  }
});

test("최고 턴과 마지막 매출은 분리되며 999개 도달 뒤에도 지급액이 보존된다",()=>{
  const run=new OreSortingRun(606);
  assert.equal(peak(run.snapshot().history),null);
  for(let t=1;t<=20;t++){
    const s=run.snapshot();
    if(s.picks.length)assert.ok(run.chooseAugment(s.picks[0].id));
    const state=run.snapshot();
    const item=state.offers.find(o=>o.cost<=state.cash&&!o.needsSwap);
    if(item) assert.ok(run.buy(item.id));
    run.startSorting();
    const b=run.settle();
    run.advance();
    check(b);
  }
  const {history}=run.snapshot();
  assert.equal(history.at(-1).largestBatch,999);
  assert.equal(peak(history).revenue,Math.max(...history.map(b=>b.revenue)));
  assert.ok(!history.at(-1).events);
  assert.equal(peak([{turn:1,revenue:80},{turn:2,revenue:80}]).turn,1);
});
