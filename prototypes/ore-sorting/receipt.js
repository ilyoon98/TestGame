"use strict";

// Read only the archived turn. Current equipment, prices and the next roll
// have no bearing on a previous settlement.
const OreReceipt = (() => {
  const {MINERALS, PROCESSES, RULES} = typeof module === "object" ? require("./catalog") : OreCatalog;

  function report(batch) {
    const rows = MINERALS.map(mineral => {
      const {id} = mineral;
      const bin = batch.bins[id];
      const sources = batch.contributions[id];
      const initial = sources.find(s=>!s.sourceId)?.supplied ?? 0;
      const awards = batch.bonuses.filter(b=>b.id===id);
      const gear = id+"-bin";
      const mode = batch.specialBins?.includes(gear) ? PROCESSES[gear] : null;
      const triggered = mode && (sources.some(s=>s.sourceId===mode.id) || awards.some(b=>b.sourceId===mode.id));
      return Object.freeze({mineral, bin, initial, extra:bin.count-initial, subtotal:batch.subtotals[id],
        sources:Object.freeze(sources.filter(s=>s.sourceId)), awards:Object.freeze(awards),
        missed: mode && !triggered ? mode : null});
    });
    const best = rows.reduce((a,b)=>a.bin.revenue >= b.bin.revenue ? a : b);
    return Object.freeze({rows:Object.freeze(rows),best,stage:Math.ceil(batch.turn/RULES.roundLength),
      turn:(batch.turn-1)%RULES.roundLength+1});
  }

  function peak(history) {
    return history.reduce((best,b)=>!best || b.revenue > best.revenue ? b : best, null);
  }
  return Object.freeze({report,peak});
})();
if (typeof module === "object") module.exports = OreReceipt;
