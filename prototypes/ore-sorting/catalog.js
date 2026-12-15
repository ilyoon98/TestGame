"use strict";

const OreCatalog = (() => {
  const RULES = Object.freeze({
    oreCount: 10, startingCash: 60, roundLength: 4, finalRound: 5, refeedLimit: 999,
    goals: Object.freeze([400, 3000, 18000, 75000, 225000, 1000000, 5000000, 25000000]),
    shopSize: 5, shopRerollBase: 5, shopRerollStep: 5,
    multipliers: Object.freeze([0, 1, 1, 1.5, 2, 3, 5, 8, 12, 20, 50]),
  });
  const MINERALS = Object.freeze([
    { id: "calcite", name: "방해석", color: "#709593", weight: 4, price: 3 },
    { id: "malachite", name: "공작석", color: "#258667", weight: 3, price: 5 },
    { id: "amethyst", name: "자수정", color: "#8b53bf", weight: 2, price: 8 },
    { id: "pyrite", name: "황철석", color: "#ba8130", weight: 1, price: 15 },
  ].map(Object.freeze));
  const mineralById = Object.freeze(Object.fromEntries(MINERALS.map(m => [m.id, m])));
  const tiers = Object.freeze({ normal: "일반", rare: "희귀", legendary: "전설" });
  function cards(tier, rows) {
    return rows.map(([id, name, art, effect, mods]) =>
      Object.freeze({ id, name, tier, art, effect, mods: Object.freeze(mods) }));
  }
  const AUGMENTS = Object.freeze([
    ...cards("normal", [
      ["first", "첫 결정 복제", "twin-crusher", "첫 원석과 같은 광물 +1개.", { first: 1 }],
      ["last", "마지막 기회", "crusher", "열 번째 원석과 같은 광물 +2개.", { last: 2 }],
      ["twins", "쌍둥이", "mixed-counter", "기본 원석 10개 중 정확히 2개 나온 광물마다 +1개.", { twins: 1 }],
      ["rare-sample", "희귀 표본", "pyrite-scale", "기본 원석 중 가장 적게 나온 광물 +2개. 동률이면 고가 우선.", { least: 2 }],
      ["mass", "대량 생산", "calcite-vein", "각 광물이 6개에 도달하면 같은 광물 +2개.", { mass: 2 }],
      ["majority", "과잉 공급", "hopper", "기본 원석 중 가장 많이 나온 광물 +1개. 동률이면 고가 우선.", { most: 1 }],
      ["gold", "골드 러시", "pyrite-bin", "첫 황철석을 두 개로 복제.", { gold: 1 }],
      ["dust", "백색 혁명", "calcite-bin", "방해석 기본가 +3.", { calcitePrice: 3 }],
      ["green", "녹색 광맥", "malachite-vein", "공작석 확률 증가. 첫 공작석 +1개.", { malachiteWeight: 1, green: 1 }],
      ["crystal", "결정 복제", "augment-amethyst", "자수정 원석을 3개 깰 때마다 자수정 +1개.", { crystal: 1 }],
      ["fund", "납품 계약", "coin", "모든 광물 기본가 +2.", { price: 2 }],
      ["start", "두 번째 투입", "recovery", "첫 원석을 한 번 더 투입.", { replay: 1 }],
    ]),
    ...cards("rare", [
      ["amethyst", "결정의 재투입", "augment-amethyst", "자수정 3개마다 1개 재투입. 재투입분은 공명 장치로 다시 집계.", { refeed: 1 }],
      ["early", "조기 달성", "mixed-counter", "8개부터 잭팟 ×50. 10개 초과 보너스 기준은 그대로.", { early: 1 }],
      ["overflow", "초과 생산", "scrap-press", "11번째부터 추가되는 광물의 판매가 3배.", { overflow: 1 }],
      ["white", "백색 물결", "calcite-vein", "방해석 7개 도달 시 방해석 +3개.", { white: 3 }],
      ["rush", "황금 쌍둥이", "pyrite-vein", "황철석 원석을 깰 때마다 황철석 +1개.", { rush: 1 }],
      ["harvest", "녹색 증식", "augment-malachite", "공작석 원석을 깰 때마다 공작석 +1개.", { harvest: 1 }],
      ["pair", "짝수의 힘", "twin-crusher", "각 통 2개마다 기본가 +2. 최대 +10.", { pair: 2 }],
      ["chain", "연속 파쇄", "crusher", "같은 원석이 연달아 깨질 때마다 해당 광물 +1개.", { chain: 1 }],
      ["echo", "끝의 잔향", "recovery", "마지막 기본 원석 3개를 순서대로 재투입.", { echo: 1 }],
      ["mono", "독점 생산", "hopper", "기본 원석에서 가장 많은 광물 +3개. 동률이면 고가 우선.", { most: 3 }],
    ]),
    ...cards("legendary", [
      ["limit", "한계 돌파", "scrap-press", "10개를 초과할 때마다 해당 통의 배율 +10.", { limit: 10 }],
      ["double", "더블 잭팟", "coin", "같은 광물 10개마다 해당 통 매출 2배. 최대 8배.", { double: 1 }],
      ["bonus", "보너스 게임", "hopper", "잭팟마다 무작위 원석 5개 추가 투입. 각 통당 한 번.", { bonus: 5 }],
      ["parallel", "평행 세계", "twin-crusher", "원석을 깰 때마다 같은 광물 +1개. 재투입에도 적용.", { parallel: 1 }],
      ["engine", "영구기관", "augment-amethyst", "자수정 3개마다 2개 재투입. 공명 장치로 재투입분도 집계. 하위 효과 대체.", { refeed: 2 }],
      ["share", "배율 공유", "mixed-counter", "모든 통이 가장 높은 수량 배율을 공유.", { share: 1 }],
      ["repeat", "시간 역행", "recovery", "마지막 기본 원석 5개를 순서대로 재투입.", { rewind: 1 }],
      ["royal", "황금 시대", "pyrite-scale", "모든 광물의 기본가 3배.", { royal: 1 }],
      ["clone", "압도적 물량", "crusher", "기본 원석 중 가장 많은 광물 +5개. 동률이면 고가 우선.", { most: 5 }],
      ["prism", "무지개 광맥", "malachite-bin", "각 광물이 처음 등장할 때마다 같은 광물 +3개.", { prism: 3 }],
    ]),
  ]);
  const EQUIPMENT = Object.freeze([
    ...MINERALS.flatMap(({ id, name }) => [
      { id: id + "-vein", name: name + " 광맥", cost: 40, mineral: id, type: "공급",
        effect: "확률 증가", mods: { [id + "Weight"]: 1 } },
      { id: id + "-bin", name: name + " 전용 통", cost: 34, mineral: id, type: "전용 통",
        effect: name + " 기본가 +3", mods: { [id + "Price"]: 3 } },
      { id: id + "-press", name: name + " 복제기", art: id, cost: 55, mineral: id, type: "파쇄",
        effect: name + " 첫 납품 +1개", mods: { [id + "Copy"]: 1 } },
    ]),
    { id: "twin-crusher", name: "쌍결정 분쇄기", cost: 55, effect: "자수정 원석 2개마다 +1개", mods: { twin: 1 } },
    { id: "pyrite-scale", name: "황철석 검정기", cost: 36, effect: "황철석 기본가 +12", mods: { pyritePrice: 12 } },
    { id: "calcite-polisher", name: "방해석 광택기", cost: 45, effect: "방해석 5개 도달 시 +1개", mods: { polish: 1 } },
    { id: "scrap-press", name: "압축 프레스", cost: 65, effect: "각 통 4개 도달 시 +1개", mods: { press: 1 } },
    { id: "mixed-counter", name: "혼합 계수기", cost: 45, effect: "모든 광물 기본가 +2", mods: { price: 2 } },
    { id: "recovery", name: "회수기", cost: 60, effect: "열 번째 원석 1회 재투입", mods: { recover: 1 } },
    { id: "scrap-value", name: "정밀 계수기", cost: 70, effect: "각 통 3개마다 기본가 +1 (최대 +3)", mods: { counter: 1 } },
    { id: "feeder", name: "보조 투입기", art: "hopper", cost: 50, effect: "첫 기본 원석 +1개", mods: { first: 1 } },
    { id: "relay", name: "연쇄 분쇄기", art: "crusher", cost: 90, effect: "연속된 같은 원석마다 +1개", mods: { chain: 1 } },
    { id: "resonator", name: "공명 장치", art: "augment-amethyst", cost: 75, effect: "첫 자수정 +1개. 재투입분도 재투입 조건에 포함", mods: { resonance: 1, amethystCopy: 1 } },
    { id: "greenhouse", name: "공작석 증식기", art: "augment-malachite", cost: 45, effect: "공작석 3개 도달 시 +2개", mods: { greenhouse: 2 } },
  ].map(item => Object.freeze({ ...item, mods: Object.freeze(item.mods) })));
  return Object.freeze({ RULES, MINERALS, mineralById, tiers, AUGMENTS, EQUIPMENT });
})();
if (typeof module === "object") module.exports = OreCatalog;
