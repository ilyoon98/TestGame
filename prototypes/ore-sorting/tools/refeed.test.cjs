"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { OreSortingRun, AUGMENTS, EQUIPMENT } = require("../game");
const { processBatch } = require("../batch");

const ores = [...Array(3).fill("amethyst"), ...Array(7).fill("calcite")];
function chain(roll, ...ids) {
  const items = ["engine", "resonator", "twin-crusher", ...ids]
    .map(id => [...AUGMENTS, ...EQUIPMENT].find(item => item.id === id));
  let rolls = 0;
  const batch = processBatch(ores, items, 1, () => { rolls++; return roll; });
  const crystals = batch.events.filter(e => e.type === "crack" && e.refeedChance !== undefined);
  return { batch, rolls, crystals };
}

test("턴마다 48개까지 난수 소비 없이 자수정 확정, 49번째부터 50%", () => {
  for (let turn = 0; turn < 2; turn++) {
    const { crystals, rolls, batch } = chain(.5);
    assert.equal(crystals.length, 50);
    assert.ok(crystals.slice(0, 48).every(e => e.mineral === "amethyst" && e.refeedChance === 1));
    assert.equal(crystals[48].refeedChance, .5);
    assert.equal(crystals[48].mineral, "calcite");
    assert.equal(rolls, 2);
    assert.equal(batch.capped, false);
  }
  assert.equal(chain(.49999).batch.bins.amethyst.count, 999);
});

test("확정 이후 남은 확률은 다른 세 광맥의 현재 가중치로 나눈다", () => {
  assert.equal(chain(.79).crystals[48].mineral, "malachite");
  assert.equal(chain(.79, "calcite-vein").crystals[48].mineral, "calcite");
  assert.equal(chain(.99, "amethyst-vein").crystals[48].mineral, "pyrite");
});

test("결정 정제기와 고순도 결정은 72개, 이후 60%로 함께 적용된다", () => {
  const { crystals, rolls } = chain(.6, "purity", "refiner");
  assert.equal(crystals[71].refeedChance, 1);
  assert.equal(crystals[72].refeedChance, .6);
  assert.equal(crystals[72].mineral, "calcite");
  assert.equal(rolls, 2);
  assert.equal(chain(.59999, "purity", "refiner").batch.capped, true);
});

test("불순물 재활용은 자수정 재투입에서 바뀐 광물에만 +2, 끝의 잔향은 제외", () => {
  const { batch, crystals } = chain(.99, "reclaim", "echo");
  assert.equal(batch.recycled, crystals.length + 3);
  assert.deepEqual(batch.contributions.pyrite, [
    { sourceId:"engine", supplied:2 }, { sourceId:"reclaim", supplied:4 },
  ]);
  assert.equal(batch.bins.calcite.count, 10);
  assert.equal(batch.bins.pyrite.count, 6);
});

test("완전 결정화는 순도 보정과 함께 있어도 100%를 유지한다", () => {
  const { batch, crystals, rolls } = chain(.99, "perfect", "refiner", "purity", "reclaim");
  assert.equal(batch.bins.amethyst.count, 999);
  assert.ok(crystals.every(e => e.refeedChance === 1));
  assert.equal(rolls, 0);
});

test("재투입 증강을 얻은 다음 선택부터 전용 증강 네 종류를 실제로 획득할 수 있다", () => {
  for (const [seed, id] of [[1764,"purity"],[130,"reclaim"],[4570,"refiner"],[20814,"perfect"]]) {
    const run = new OreSortingRun(seed);
    assert.ok(run.snapshot().picks.every(item => !item.requiresRefeed));
    assert.ok(run.chooseAugment("engine"));
    run.startSorting(); run.settle(); run.advance();
    const cash = run.snapshot().cash;
    assert.ok(run.chooseAugment(id));
    assert.equal(run.snapshot().cash, cash);
    assert.deepEqual(run.snapshot().refeed, {
      guaranteed:id === "refiner" ? 72 : 48, chance:id === "perfect" ? 1 : id === "purity" ? .6 : .5,
    });
  }
});
