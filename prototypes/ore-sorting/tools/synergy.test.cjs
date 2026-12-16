"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {AUGMENTS, EQUIPMENT} = require("../game");
const {processBatch} = require("../batch");

function process(ores, ...ids) {
  const items = ids.map(id => [...AUGMENTS, ...EQUIPMENT].find(item => item.id === id));
  const result = processBatch(ores, items, 1, () => .99);
  for (const [id, sources] of Object.entries(result.contributions)) {
    assert.equal(sources.reduce((sum, source) => sum + source.supplied, 0), result.bins[id].count);
    assert.ok(Object.isFrozen(sources) && sources.every(Object.isFrozen));
  }
  return result;
}

test("공작석 증식 도중 압축 프레스가 끼어들어도 각 발동의 누적 수량과 순서가 유지된다", () => {
  const result = process(Array(4).fill("malachite"), "greenhouse", "scrap-press", "mass");
  assert.deepEqual(result.events.filter(e => e.sourceId).map(e => [e.sourceId, e.supplied]), [
    ["greenhouse", 1], ["scrap-press", 1], ["greenhouse", 2], ["mass", 1], ["mass", 2],
  ]);
  assert.deepEqual(result.contributions.malachite, [
    {sourceId:null, supplied:4}, {sourceId:"greenhouse", supplied:2},
    {sourceId:"scrap-press", supplied:1}, {sourceId:"mass", supplied:2},
  ]);
  assert.equal(result.revenue, 900);
});

test("가격 상승, 배율 공유와 정산 할증은 추가 광물을 만들지 않는다", () => {
  const result = process(["pyrite", "calcite", "calcite", "calcite"], "pair", "share", "small");
  assert.ok(result.events.some(e => e.adjustment));
  assert.ok(result.events.some(e => e.updated && Object.keys(e.updated).length > 1));
  assert.ok(!result.events.some(e => e.sourceId));
  assert.deepEqual(result.contributions.pyrite, [{sourceId:null, supplied:1}]);
});

test("999개 정산에서 영구기관은 예약한 원석 중 실제로 파쇄한 개수만 표시한다", () => {
  const result = process([...Array(3).fill("amethyst"), ...Array(7).fill("calcite")],
    "engine", "twin-crusher", "resonator", "perfect");
  assert.equal(result.bins.amethyst.count, 999);
  assert.equal(result.contributions.amethyst.find(s => s.sourceId === "engine").supplied, result.recycled);
  assert.ok(result.events.reduce((sum,e) => sum + (e.returned || 0), 0) > result.recycled);
});
