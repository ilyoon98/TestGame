"use strict";

// Ordered examples of real interactions, not bonuses. A card gets at most one
// relationship, chosen only from the player's currently installed loadout.
const OreLinks = (() => {
  const { PROCESSES } = typeof module === "object" ? require("./catalog") : OreCatalog;
  const pairs = [
    ["facet", "engine", "절단 시 정지", true],
    ["facet", "amethyst", "절단 시 정지", true],
    ["precision", "factory", "12개부터 보너스 없음", true],
    ["precision", "white", "7 → 10개"],
    ["precision", "double", "10개 ×24 ×2"],
    ["fresh", "early", "8~12개 ×50 ×5"],
    ["fresh", "greenhouse", "3 → 5개"],
    ["fresh", "harvest", "원석 3개로 6개"],
    ["facet", "twin-crusher", "원석 2개로 3개"],
    ["facet", "parallel", "원석 3개로 6개"],
    ["facet", "crystal", "3번째 원석 +1"],
    ["casting", "rush", "기본 2개 → 8개"],
    ["casting", "mass", "2 → 6 → 8개"],
    ["casting", "gold", "기본 2개 → 7개"],
    ["casting", "pyrite-vein", "2개 이상 노리기"],
    ["casting", "scarcity", "1개 ×10 / 2개 +4"],
    ["resonator", "engine", "재투입도 연쇄"],
    ["resonator", "amethyst", "재투입도 연쇄"],
    ["twin-crusher", "engine", "2개 파쇄 → 3개"],
    ["twin-crusher", "amethyst", "2개 파쇄 → 3개"],
    ["engine", "perfect", "끝까지 100%"],
    ["amethyst", "perfect", "끝까지 100%"],
    ["twin-crusher", "crystal", "원석 6개로 11개"],
    ["amethyst-press", "engine", "첫 자수정 +1"],
    ["amethyst-press", "amethyst", "첫 자수정 +1"],
    ["engine", "parallel", "재투입도 +1"],
    ["amethyst", "parallel", "재투입도 +1"],
    ["white", "mass", "6 → 8 → 11개"],
    ["white", "calcite-polisher", "5 → 6 / 7 → 10"],
    ["white", "double", "7 → 10개 ×2"],
    ["white", "exchange", "10개 → 황철석 +1"],
    ["factory", "calcite-polisher", "5·15·25개…"],
    ["factory", "calcite-press", "1·11·21개…"],
    ["factory", "scrap-press", "4·14·24개…"],
    ["factory", "white", "7·17·27개…"],
    ["factory", "mass", "6·16·26개…"],
    ["expansion", "calcite-polisher", "5개에서 +2"],
    ["expansion", "scrap-press", "방해석 4개에 +2"],
    ["expansion", "calcite-press", "첫 방해석 +2"],
    ["scrap-press", "calcite-polisher", "4 → 5 → 6개"],
    ["greenhouse", "scrap-press", "3 → 5 → 6개"],
    ["greenhouse", "mass", "3 → 5 / 6 → 8"],
    ["greenhouse", "harvest", "원석 2개로 6개"],
    ["greenhouse", "green", "원석 2개로 5개"],
    ["evergreen", "overgrowth", "이월 2개마다 +1"],
    ["culture", "overgrowth", "이월 2개마다 +1"],
    ["evergreen", "greenhouse", "이월도 증식"],
    ["culture", "greenhouse", "이월도 증식"],
    ["evergreen", "harvest", "복제분도 이월"],
    ["culture", "harvest", "복제분도 이월"],
    ["scarcity", "appraisal", "단가 상승 후 ×10"],
    ["scarcity", "roulette", "첫 등장 배율 ×10"],
    ["scarcity", "pyrite-press", "복제분도 ×10"],
    ["scarcity", "gold", "복제분도 ×10"],
    ["scarcity", "rush", "복제분도 ×10"],
    ["scarcity", "pyrite-scale", "단가 +12 후 ×10"],
    ["pyrite-press", "gold", "첫 황철석 3개"],
    ["pyrite-scale", "rush", "복제분도 +12원"],
    ["pyrite-scale", "gold", "복제분도 +12원"],
    ["pyrite-vein", "rush", "파쇄마다 +1"],
    ["malachite-vein", "harvest", "파쇄마다 +1"],
    ["calcite-vein", "white", "7개 노리기"],
    ["amethyst-vein", "crystal", "3개 노리기"],
    ["amethyst-vein", "engine", "3개 노리기"],
    ["amethyst-vein", "amethyst", "3개 노리기"],
    ["scrap-press", "mass", "4 → 5 / 6 → 8"],
    ["feeder", "first", "첫 원석 3개"],
    ["relay", "chain", "연속 파쇄 +2"],
    ["recovery", "chain", "마지막 연속 시 +1"],
    ["scrap-value", "pair", "수량별 단가 상승"],
    ["mixed-counter", "royal", "모든 기본가 +6"],
    ["limit", "share", "초과 배율 공유"],
    ["cascade", "reaction", "다른 통도 +2"],
    ["early", "bonus", "8개에 원석 +5"],
    ["prism", "scrap-press", "첫 납품 → 5개"],
    ["shift", "feeder", "예약 첫 원석 +1"],
  ];

  function suspended(item, specialBins) {
    return specialBins.includes("amethyst-bin") && Boolean(item.mods?.refeed || item.requiresRefeed);
  }

  function match(candidate, {owned, augments, specialBins}, retiredId) {
    if (candidate.sold) return null;
    const active = owned.filter(o => o.id !== retiredId).map(o => specialBins.includes(o.id) ? PROCESSES[o.id] : o);
    const cut = active.some(item => item.id === "facet");
    const partners = [...active, ...augments.filter(item => !cut || !(item.mods.refeed || item.requiresRefeed))];
    const id = PROCESSES[candidate.id]?.id ?? candidate.id;
    if (cut && (candidate.mods?.refeed || candidate.requiresRefeed)) {
      return { partner: PROCESSES["amethyst-bin"], detail:"기본 판매 필요", warning:true };
    }
    for (const [a,b,detail,warning=false] of pairs) {
      if (id !== a && id !== b) continue;
      const partner = partners.find(item => item.id === (id === a ? b : a));
      if (partner) return {partner,detail,warning};
    }
    const motor = candidate.motorKey ? partners.find(p=>p.mods.motor)
      : candidate.mods?.motor && partners.find(p=>p.motorKey);
    if (motor) return {partner:motor, detail:"연결 시 복제 ×2", warning:false};
    return null;
  }

  return Object.freeze({ match, suspended });
})();
if (typeof module === "object") module.exports = OreLinks;
