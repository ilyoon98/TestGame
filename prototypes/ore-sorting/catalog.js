"use strict";

const OreCatalog = (() => {
  const RULES = Object.freeze({
    oreCount: 10, startingCash: 60, roundLength: 4, finalRound: 5, refeedLimit: 999,
    guaranteedRefeeds: 48, refeedChance: .5,
    pyriteBonusRounds: 2, pyritePremium: 5,
    goals: Object.freeze([3000, 27000, 60000, 280000, 500000]),
    shopSize: 5, shopRerollBase: 5, shopRerollStep: 5,
    focusStage: 3, focusGoalRate: 10, focusAverageRate: 40,
    baseSlots: 4, expansionFloors: Object.freeze([400, 3500, 25000]),
    expansionRates: Object.freeze([35, 100, 200]), kitRate: 15, kitChance: .15,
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
  function cards(tier, rows, requiresRefeed = false) {
    return rows.map(([id, name, effect, mods]) =>
      Object.freeze({ id, name, tier, requiresRefeed, art: "augments/" + id, effect, mods: Object.freeze(mods) }));
  }
  const AUGMENTS = Object.freeze([
    ...cards("normal", [
      ["first", "첫 결정 복제", "첫 원석과 같은 광물 +1개.", { first: 1 }],
      ["last", "마지막 기회", "열 번째 원석과 같은 광물 +2개.", { last: 2 }],
      ["twins", "쌍둥이", "기본 원석 10개 중 정확히 2개 나온 광물마다 +1개.", { twins: 1 }],
      ["rare-sample", "희귀 표본", "기본 원석 중 가장 적게 나온 광물 +2개. 동률이면 고가 우선.", { least: 2 }],
      ["mass", "대량 생산", "각 광물이 6개에 도달하면 같은 광물 +2개.", { mass: 2 }],
      ["majority", "과잉 공급", "기본 원석 중 가장 많이 나온 광물 +1개. 동률이면 고가 우선.", { most: 1 }],
      ["gold", "골드 러시", "첫 황철석을 두 개로 복제.", { gold: 1 }],
      ["dust", "백색 혁명", "방해석 기본가 +3.", { calcitePrice: 3 }],
      ["green", "녹색 광맥", "공작석 확률 증가. 첫 공작석 +1개.", { malachiteWeight: 1, green: 1 }],
      ["crystal", "결정 복제", "자수정 원석을 3개 깰 때마다 자수정 +1개.", { crystal: 1 }],
      ["fund", "납품 계약", "모든 광물 기본가 +2.", { price: 2 }],
      ["start", "두 번째 투입", "첫 원석을 한 번 더 투입.", { replay: 1 }],
      ["vacancy", "빈자리 수당", "빈 설비 칸마다 첫 광물 +1개. 최대 3개.", { vacancy: 1 }],
      ["coupon", "정비 쿠폰", "매 라운드 첫 상점 리롤 무료. 다음 비용은 그대로.", { coupon: 1 }],
      ["small", "소량 할증", "정산 때 1~3개인 통의 매출 3배.", { small: 1 }],
      ["drill", "공동 시추", "기본 원석에 자수정과 황철석이 모두 있으면 각각 +1개.", { drill: 1 }],
    ]),
    ...cards("rare", [
      ["amethyst", "결정의 재투입", "자수정 3개마다 1개 재투입. 공명 장치로 연쇄.", { refeed: 1 }],
      ["early", "조기 달성", "8개부터 잭팟 ×50. 10개 초과 보너스 기준은 그대로.", { early: 1 }],
      ["overflow", "초과 생산", "11번째부터 추가되는 광물의 판매가 3배.", { overflow: 1 }],
      ["white", "백색 물결", "방해석 7개 도달 시 방해석 +3개.", { white: 3 }],
      ["rush", "황금 쌍둥이", "황철석 원석을 깰 때마다 황철석 +1개.", { rush: 1 }],
      ["harvest", "녹색 증식", "공작석 원석을 깰 때마다 공작석 +1개.", { harvest: 1 }],
      ["chain", "연속 파쇄", "같은 원석이 연달아 깨질 때마다 해당 광물 +1개.", { chain: 1 }],
      ["pair", "짝수의 힘", "각 통 2개마다 기본가 +2. 최대 +10.", { pair: 2 }],
      ["echo", "끝의 잔향", "마지막 기본 원석 3개를 순서대로 재투입.", { echo: 1 }],
      ["mono", "독점 생산", "기본 원석에서 가장 많은 광물 +3개. 동률이면 고가 우선.", { most: 3 }],
      ["resort", "역선별", "기본 원석 중 딱 1개 나온 광물마다 무작위 원석 1개 추가 투입.", { resort: 1 }],
      ["clearance", "재고 털이", "이번 턴 유료 상점 리롤마다 마지막 광물 +1개. 최대 3개.", { clearance: 1 }],
      ["filter", "불순물 제거", "방해석 가중치 절반. 다른 광물의 확률 증가.", { calciteWeight: -1 }],
      ["artisan", "숙련공", "매 턴 먼저 6개가 된 광물은 다음 턴부터 기본가 +1. 광물별 최대 +5.", { artisan: 1 }],
    ]),
    ...cards("legendary", [
      ["limit", "한계 돌파", "11번째부터 개당 배율 +10. 이월된 공작석은 개당 +2.", { limit: 10, carryLimit: 2 }],
      ["double", "더블 잭팟", "같은 광물 10개마다 해당 통 매출 2배. 최대 8배.", { double: 1 }],
      ["bonus", "보너스 게임", "잭팟마다 무작위 원석 5개 추가 투입. 각 통당 한 번.", { bonus: 5 }],
      ["parallel", "평행 세계", "원석을 깰 때마다 같은 광물 +1개. 재투입에도 적용.", { parallel: 1 }],
      ["engine", "영구기관", "자수정 3개마다 2개 재투입. 공명 장치로 연쇄. 결정의 재투입 대체.", { refeed: 2 }],
      ["share", "배율 공유", "모든 통이 가장 높은 수량 배율을 공유.", { share: 1 }],
      ["repeat", "시간 역행", "마지막 기본 원석 5개를 순서대로 재투입.", { rewind: 1 }],
      ["royal", "황금 시대", "모든 광물의 기본가 3배.", { royal: 1 }],
      ["clone", "압도적 물량", "기본 원석 중 가장 많은 광물 +5개. 동률이면 고가 우선.", { most: 5 }],
      ["prism", "무지개 광맥", "각 광물이 처음 등장할 때마다 같은 광물 +3개.", { prism: 3 }],
      ["joint", "합동 출하", "서로 다른 두 통이 6개씩 모이면 둘 다 최소 ×50. 턴당 한 쌍.", { joint: 1 }],
      ["motor", "대형 모터", "상점에서 빈 칸 1개를 써서 복제 설비 하나의 추가 납품량 2배.", { motor: 1 }],
      ["shift", "교대 근무", "첫 잭팟 광물을 다음 턴 첫 3개로 예약. 예약분은 재예약 집계 제외.", { shift: 1 }],
      ["dual", "이중 승인", "다른 두 증강을 모두 획득. 이번 판 설비 한도 −2칸.", { dual: 1 }],
    ]),
    ...cards("normal", [
      ["purity", "고순도 결정", "확정 구간 이후 재투입 자수정 확률 +10%p. 50% → 60%.", { purity: .1 }],
    ], true),
    ...cards("rare", [
      ["refiner", "결정 정제기", "턴마다 자수정 확정 재투입 +24개. 48개 → 72개.", { guaranteed: 24 }],
      ["reclaim", "불순물 재활용", "자수정 재투입에서 다른 광물이 나오면 그 광물 +2개.", { impurity: 2 }],
    ], true),
    ...cards("legendary", [
      ["perfect", "완전 결정화", "자수정 재투입 확률이 끝까지 100%로 유지됩니다.", { perfect: 1 }],
    ], true),
    ...cards("rare", [
      ["expansion", "생산 라인 증설", "방해석 1·4·5개에서 작동하는 복제기, 압축 프레스, 광택기의 생산량 2배.", { expansion: 1 }],
      ["culture", "결정 배양", "공작석의 50%를 다음 턴에 추가 납품. 스테이지를 넘을 때 이월량 절반.", { carry: .5 }],
      ["overgrowth", "과잉 번식", "이월된 공작석 2개마다 공작석 +1개.", { overgrowth: 1 }],
      ["appraisal", "가치 축적", "황철석이 아닌 기본 원석 1개마다 황철석 단가 +10. 3스테이지부터 +5.", { appraisal: 5, earlyAppraisal: 10 }],
      ["scarcity", "희소 가치", "기본 원석 중 황철석이 딱 1개면 복제분까지 황철석 매출 ×10.", { scarcity: 10 }],
      ["reaction", "연쇄 반응", "잭팟을 달성할 때마다 다른 세 광물 +2개씩. 통마다 한 번.", { reaction: 2 }],
      ["exchange", "등가 교환", "방해석 10개마다 황철석 +1개.", { exchange: 1 }],
    ]),
    ...cards("legendary", [
      ["factory", "무한 생산 라인", "방해석 10개마다 수량 조건을 초기화. 11·14·15·16·17개에서 다시 발동.", { factory: 1 }],
      ["whiteout", "백색 대폭발", "방해석 잭팟 시 방해석을 추가한 설비·증강 종류마다 방해석 매출 ×2. 최대 ×64.", { whiteout: 1 }],
      ["evergreen", "영원한 성장", "공작석 100%를 다음 턴에 추가 납품. 스테이지 전환 시 절반. 결정 배양 대체.", { carry: 1 }],
      ["roulette", "황금 룰렛", "첫 황철석 앞의 기본 원석마다 황철석 매출 ×2. 기본 황철석이 없으면 미발동.", { roulette: 1 }],
      ["cascade", "대연쇄", "잭팟을 달성한 광물 종류마다 전체 매출 ×2. 최대 ×16.", { cascade: 1 }],
    ]),
  ]);
  const EQUIPMENT = Object.freeze([
    ...MINERALS.flatMap(({ id, name }) => [
      { id: id + "-vein", name: name + " 광맥", cost: 40, mineral: id, type: "공급",
        effect: "확률 증가", mods: { [id + "Weight"]: 1 } },
      { id: id + "-bin", name: name + " 전용 통", cost: 34, mineral: id, type: "전용 통",
        effect: name + " 기본가 +3", mods: { [id + "Price"]: 3 } },
      { id: id + "-press", name: name + " 복제기", cost: 55, mineral: id, type: "파쇄",
        effect: name + " 첫 납품 +1개", mods: { [id + "Copy"]: 1 } },
    ]),
    { id: "twin-crusher", name: "쌍결정 분쇄기", cost: 55, effect: "자수정 원석 2개마다 +1개", mods: { twin: 1 } },
    { id: "pyrite-scale", name: "황철석 검정기", cost: 36, effect: "황철석 기본가 +12", mods: { pyritePrice: 12 } },
    { id: "calcite-polisher", name: "방해석 광택기", cost: 45, effect: "방해석 5개 도달 시 +1개", mods: { polish: 1 } },
    { id: "scrap-press", name: "압축 프레스", cost: 65, effect: "각 통 4개 도달 시 +1개", mods: { press: 1 } },
    { id: "mixed-counter", name: "혼합 계수기", cost: 45, effect: "모든 광물 기본가 +2", mods: { price: 2 } },
    { id: "recovery", name: "회수기", cost: 60, effect: "열 번째 원석 1회 재투입", mods: { recover: 1 } },
    { id: "scrap-value", name: "정밀 계수기", cost: 70, effect: "각 통 3개마다 기본가 +1 (최대 +3)", mods: { counter: 1 } },
    { id: "feeder", name: "보조 투입기", cost: 50, effect: "첫 기본 원석 +1개", mods: { first: 1 } },
    { id: "relay", name: "연쇄 분쇄기", cost: 90, effect: "연속된 같은 원석마다 +1개", mods: { chain: 1 } },
    { id: "resonator", name: "공명 장치", cost: 75, effect: "첫 자수정 +1개. 재투입분도 재투입 조건에 포함", mods: { resonance: 1, amethystCopy: 1 } },
    { id: "greenhouse", name: "공작석 증식기", cost: 45, effect: "공작석 3개 도달 시 +2개", mods: { greenhouse: 2 } },
  ].map(item => Object.freeze({ ...item, mods: Object.freeze(item.mods),
    motorKey: Object.keys(item.mods).find(key => key.endsWith("Copy") ||
      ["twin","polish","press","first","chain","greenhouse"].includes(key)) })));
  // Alternative settings of an installed bin. They never enter the shop or reward pools.
  const PROCESSES = Object.freeze(Object.fromEntries([
    ["calcite", "precision", "정량 납품", "10개 ×24 · 9/11개 ×3",
      "방해석이 정확히 10개면 매출 ×24. 9개나 11개면 ×3.", [[9,3],[10,24],[11,3],[12,0]]],
    ["malachite", "fresh", "제철 출하", "6~12개 ×5 · 이월 유지",
      "최종 수량이 6~12개면 공작석 매출 ×5. 이월량은 그대로.", [[6,5],[13,0]]],
    ["amethyst", "facet", "결정 절단", "재투입 정지 · 최대 ×4",
      "결정의 재투입·영구기관 정지. 자수정 3~5개면 매출 ×2, 6개 이상 ×4.", [[3,2],[6,4]]],
    ["pyrite", "casting", "금괴 주조", "기본 2개째에 +4개",
      "두 번째 기본 황철석을 깰 때 황철석 +4개. 턴당 한 번.", [[2,4]], true],
  ].map(([mineral, id, name, brief, effect, bands, copiesRaw = false]) => [mineral + "-bin",
    Object.freeze({ mineral, id, name, brief, effect, copiesRaw,
      bands: Object.freeze(bands.map(([at,value])=>Object.freeze({at,value}))),
      mods: Object.freeze({ [id]: copiesRaw ? bands[0][1] : 1 }) })])));

  // The tray light and settlement read the same thresholds. A zero payout
  // means the shipment has grown past the last qualifying size.
  function processBand(mode, count) {
    return mode.bands.findLast(band => count >= band.at);
  }
  const SLOT_KIT = Object.freeze({ id: "slot-kit", name: "보조 장착대", cost: 80,
    effect: "설비 칸 +1 · 판당 1회", slots: 1 });
  return Object.freeze({ RULES, MINERALS, mineralById, tiers, AUGMENTS, EQUIPMENT, PROCESSES, processBand, SLOT_KIT });
})();
if (typeof module === "object") module.exports = OreCatalog;
