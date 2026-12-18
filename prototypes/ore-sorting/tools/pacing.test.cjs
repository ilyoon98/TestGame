"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { OreSortingRun, AUGMENTS, EQUIPMENT, PROCESSES, RULES } = require("../game");
const OreForecast = require("../hints");
const { processBatch } = require("../batch");

// Strings choose cards, arrays buy equipment then operate, E closes the stage.
function play(seed, steps) {
  const run = new OreSortingRun(seed);
  for (const step of steps) {
    if (step === "E") assert.ok(run.submitEarly());
    else if (typeof step === "string") assert.ok(run.chooseAugment(step), step);
    else {
      for (const id of step) assert.ok(run.buy(id), id);
      if (step.includes("calcite-bin")) assert.ok(run.configureBin("calcite-bin", true));
      assert.ok(run.startSorting());
      assert.ok(run.settle());
      assert.ok(run.advance());
    }
  }
  return run;
}

test("첫 가동 후 증강을 고른 뒤에만 조기 제출 가능. 보상·매출·기록과 추가 진열", () => {
  const run = play(196, ["vacancy", ["calcite-bin"]]);
  assert.equal(run.submitEarly(),false);
  run.chooseAugment("white");
  const before = run.snapshot();
  assert.deepEqual(before.early,{skipped:3,remaining:33059});
  assert.ok(run.submitEarly());
  assert.equal(run.submitEarly(),false);
  assert.equal(run.advance(),false);
  const reward = run.snapshot();
  assert.equal(reward.cash,before.early.remaining);
  assert.equal(reward.phase,"reward");
  assert.equal(reward.picks.length,3);
  assert.ok(reward.picks.every(p=>p.tier==="legendary"));
  assert.equal(reward.history.length,1);
  assert.equal(reward.history[0].skipped,3);
  assert.equal(reward.average,before.average);
  assert.deepEqual(reward.training,before.training);
  assert.ok(run.chooseAugment(reward.picks[0].id));
  const next = run.snapshot();
  assert.equal(next.turn,5);
  assert.equal(next.stageRevenue,0);
  assert.equal(next.submittable,0);
  assert.equal(run.submitEarly(),false);
  assert.equal(next.offers.length,8);
  assert.equal(new Set(next.offers.map(o=>o.id)).size,8);
  assert.ok(run.buy(next.offers[5].id));
  assert.ok(run.snapshot().offers[5].sold);
  assert.ok(run.startSorting());
  const result = run.settle();
  assert.equal(run.snapshot().stageRevenue,result.revenue);
  assert.equal(run.snapshot().average,(before.average+result.revenue)/2);
  assert.deepEqual(run.snapshot().history.map(b=>b.turn),[1,5]);
  run.advance();
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.equal(run.snapshot().offers.length,5);
});

test("제출서를 반복 조회해도 다음 상품, 가격, 보상이나 원석이 바뀌지 않는다", () => {
  const steps=["rush",["calcite-press"],"mass",["relay","twin-crusher","greenhouse"]];
  const run=play(87,steps);
  const initial=run.snapshot();
  const quote=run.submissionPreview();
  assert.deepEqual(quote.extras.map(o=>[o.id,o.cost]),[["amethyst-vein",320],["slot-kit",400]]);
  assert.deepEqual(run.submissionPreview(),quote);
  assert.deepEqual(run.snapshot(),initial);
  assert.ok(run.submitEarly());
  assert.equal(run.submissionPreview(),null);
  const control=play(87,[...steps,"E"]);
  assert.deepEqual(run.snapshot(),control.snapshot());
  const pick=run.snapshot().picks.find(p=>p.id!=="dual").id;
  for(const r of [run,control]) assert.ok(r.chooseAugment(pick));
  const prices=items=>items.map(i=>[i.id,i.cost]);
  assert.deepEqual(prices(run.snapshot().offers.slice(RULES.shopSize)),prices(quote.extras));
  assert.deepEqual(run.startSorting(),control.startSorting());
});

test("이중 승인으로 설비를 소각해도 조기 제출서에서 본 상품을 받는다", () => {
  const run=play(48,["twins",["twin-crusher"],"mono",["feeder","mixed-counter","amethyst-press"]]);
  assert.ok(run.buy("slot-kit"));
  const preview=run.submissionPreview();
  assert.ok(run.submitEarly());
  assert.ok(run.chooseAugment("dual",["twin-crusher"]));
  assert.deepEqual(run.snapshot().offers.slice(RULES.shopSize).map(o=>o.id),preview.extras.map(o=>o.id));
  assert.ok(run.startSorting());
  run.settle();
  run.advance();
  assert.ok(run.chooseAugment(run.snapshot().picks[0].id));
  assert.equal(run.snapshot().offers.length,RULES.shopSize);
});

test("무료 리롤에는 추가 진열을 유지하고 유료 리롤은 5칸으로 돌아온다", () => {
  const run = play(631, ["roulette", [], "coupon", "E"]);
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.equal(run.snapshot().shopRerollCost,0);
  assert.ok(run.rerollShop());
  assert.equal(run.snapshot().offers.length,8);
  assert.ok(run.snapshot().shopRerollCost>0);
  assert.ok(run.rerollShop());
  assert.equal(run.snapshot().offers.length,5);
});

test("제출 가능한 상태에서 설비를 사면 잔액을 다시 확인한다", () => {
  const run = play(125, ["chain",["calcite-bin"],"last",["calcite-polisher"],["scrap-press"]]);
  assert.equal(run.snapshot().early.skipped,1);
  assert.ok(run.buy("amethyst-bin"));
  assert.equal(run.snapshot().early,null);
  assert.equal(run.submissionPreview(),null);
  assert.equal(run.submitEarly(),false);
  assert.ok(run.startSorting());
});

test("교대 근무 예약과 이월량은 건너뛴 턴 수에 영향받지 않는다", () => {
  const run = play(12, ["exchange",["calcite-bin"],"mass",["calcite-vein","scrap-press"],"E","shift",[],"first",[],"E"]);
  assert.equal(run.snapshot().reservation,"calcite");
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.deepEqual(run.startSorting().filter(e=>e.type==="crack").slice(0,3).map(e=>e.mineral),Array(3).fill("calcite"));
  const grow = play(1, ["royal",["calcite-bin"],"last",[],["scrap-press","calcite-polisher","greenhouse"],
    "E","prism",[],"resort","E","culture",[],"mass",[]]);
  assert.equal(grow.snapshot().carry,11);
  assert.equal(grow.submissionPreview().carry,5);
  assert.equal(grow.snapshot().early.skipped,2);
  assert.ok(grow.submitEarly());
  assert.equal(grow.snapshot().carry,5);
  grow.chooseAugment(grow.snapshot().picks[0].id);
  assert.equal(grow.snapshot().carry,5);
  assert.equal(grow.snapshot().offers.length,7);
});

test("마지막 조기 제출은 바로 승리. 무한 모드의 첫 상점으로 혜택 승계", () => {
  const run = play(54, ["dust",["calcite-vein"],"mass",[],[],["calcite-polisher","relay"],
    "whiteout",["calcite-bin"],"share","E","green",[],"pair",[],[],"E","echo",[],"expansion",[],"E","evergreen",[],"chain","E"]);
  const end = run.snapshot();
  assert.equal(end.phase,"complete");
  assert.equal(end.history.length,11);
  assert.equal(end.picks.length,0);
  assert.equal(end.carry,4);
  assert.ok(run.continueEndless());
  assert.equal(run.continueEndless(),false);
  run.chooseAugment(run.snapshot().picks[0].id);
  assert.equal(run.snapshot().turn,21);
  assert.equal(run.snapshot().offers.length,8);
  assert.equal(run.snapshot().stageRevenue,0);
});

const all = [...AUGMENTS,...EQUIPMENT,...Object.values(PROCESSES)];
const items = (...ids)=>ids.map(id=>all.find(i=>i.id===id));
function delivery(forecast,mineral,count) {
  forecast.reveal({type:"sale",mineral,count,returned:0,effects:[]});
  return forecast.current();
}

test("마지막 원석의 적중 여부와 무관하게 백색 물결 +3 예고가 같다", () => {
  for (const hit of [false,true]) {
    const gear = items("white");
    const ores = [...Array(6).fill("calcite"),...Array(3).fill("pyrite"),hit?"calcite":"malachite"];
    const result = processBatch(ores,gear,1,()=>.5);
    const forecast = new OreForecast(gear);
    for (const event of result.events) {
      if (event.index === RULES.oreCount) assert.deepEqual(forecast.current(),
        {mineral:"calcite",count:6,source:"white",extra:3,jackpot:true});
      forecast.reveal(event);
    }
    assert.equal(forecast.current(),null);
    assert.equal(result.jackpots,Number(hit));
  }
});

test("직접 잭팟 > 연계 잭팟 > 일반 연계. 조기 달성과 제철 출하 경계", () => {
  const f = new OreForecast(items("early","white","greenhouse"));
  assert.equal(delivery(f,"malachite",2).source,"greenhouse");
  assert.equal(delivery(f,"calcite",6).source,"white");
  assert.equal(delivery(f,"amethyst",7).mineral,"amethyst");
  const fresh = new OreForecast(items("fresh"));
  assert.equal(delivery(fresh,"malachite",5).range,"6~12");
  assert.equal(delivery(fresh,"malachite",12).warning,true);
  assert.equal(delivery(fresh,"malachite",13),null);
  assert.equal(delivery(new OreForecast(items("precision")),"calcite",10),null);
});

test("영구기관은 실제 재투입 예약 수로 확률 계산. 결정 절단은 예고도 끈다", () => {
  const f = new OreForecast(items("amethyst","engine"));
  assert.deepEqual(delivery(f,"amethyst",2).chances,[1,1]);
  for (let i=1;i<=24;i++) f.reveal({type:"sale",mineral:"amethyst",count:i*3,returned:2,effects:["engine"]});
  assert.deepEqual(delivery(f,"amethyst",74).chances,[.5,.5]);
  assert.equal(delivery(new OreForecast(items("engine","facet")),"amethyst",2),null);
});
