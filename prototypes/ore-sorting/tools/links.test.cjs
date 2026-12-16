"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {MINERALS, AUGMENTS, EQUIPMENT, PROCESSES, SLOT_KIT} = require("../catalog");
const {processBatch} = require("../batch");
const {match, suspended} = require("../links");

const all = [...AUGMENTS,...EQUIPMENT,...Object.values(PROCESSES),SLOT_KIT];
const find = id => all.find(item=>item.id===id);
function loadout(...ids) {
  const active = ids.map(find);
  return {owned:EQUIPMENT.filter(i=>active.includes(i) || active.includes(PROCESSES[i.id])),
    specialBins:Object.keys(PROCESSES).filter(bin=>active.includes(PROCESSES[bin])),
    augments:active.filter(i=>i.tier)};
}

test("보유한 짝이 있을 때만 표시하고 판매 완료·소각·비활성은 제외", () => {
  const gear = loadout("calcite-polisher");
  assert.equal(match(find("white"),loadout()),null);
  assert.equal(match(find("white"),gear).partner.id,"calcite-polisher");
  assert.equal(match(find("white"),gear,"calcite-polisher"),null);
  assert.equal(match({...find("white"), sold:true},gear),null);
  assert.equal(match(find("white"),loadout("calcite-bin")),null);
  assert.equal(match(find("white"),loadout("precision")).partner.id,"precision");
  assert.equal(match(find("calcite-bin"),loadout("white")).detail,"7 → 10개");
  assert.equal(match(SLOT_KIT,gear),null);
});

test("결정 절단은 자동 재투입 연계보다 정지 경고가 우선", () => {
  const gear = loadout("engine","facet","resonator");
  assert.equal(match(find("twin-crusher"),gear).partner.id,"facet");
  assert.equal(match(find("perfect"),gear).warning,true);
  assert.equal(match(find("amethyst-bin"),loadout("engine","crystal")).warning,true);
  assert.ok(suspended(find("engine"),gear.specialBins));
  assert.ok(suspended(find("perfect"),gear.specialBins));
  assert.ok(!suspended(find("crystal"),gear.specialBins));
  assert.equal(match(find("twin-crusher"),gear,"amethyst-bin").partner.id,"engine");
});

test("표시한 복제 조합은 해당 원석과 두 부품만으로 실제 수량에 도달한다", () => {
  for (const [id,other,index,n,count] of [
    ["twin-crusher","crystal",2,6,11],["casting","gold",3,2,7],
    ["casting","rush",3,2,8],["casting","mass",3,2,8],
    ["greenhouse","harvest",1,2,6],["greenhouse","green",1,2,5],
    ["scrap-press","calcite-polisher",0,4,6],["precision","white",0,7,10],
  ]) {
    const mineral=MINERALS[index].id;
    const link=match(find(id),loadout(other));
    assert.equal(link.partner.id,other);
    assert.ok(link.detail.includes(count+"개"));
    const result=processBatch(Array(n).fill(mineral),[find(id),find(other)],1,()=>0);
    assert.equal(result.bins[mineral].count,count);
  }
});

test("항목마다 그림과 효과와 수정 수치가 있고 어떤 보유 조합에서도 상태를 바꾸지 않는다", () => {
  for (const item of all) {
    assert.ok(item.name && item.effect && (item.mods || item.slots),item.id);
    for (const other of all) {
      const state=loadout(other.id);
      for (const field of Object.values(state)) Object.freeze(field);
      const link=match(item,Object.freeze(state));
      if (link) assert.ok(all.includes(link.partner) && link.detail);
    }
  }
});
