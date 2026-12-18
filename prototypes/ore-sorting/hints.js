"use strict";

// Read only disclosed cracks and visible shipments. No batch, queue or RNG access.
const OreForecast = (() => {
  const { RULES, MINERALS } = typeof module === "object" ? require("./catalog") : OreCatalog;
  const batch = typeof module === "object" ? require("./batch") : OreBatch;

  return class OreForecast {
    #setup;
    #motor;
    #counts = {};
    #basics = RULES.oreCount;
    #returns = 0;
    #gold = 0;
    #crystals = 0;
    #stopped = false;
    #engine;

    constructor(items, motor) {
      this.#setup = batch.profile(items);
      this.#motor = motor;
      this.#engine = this.#setup.sources.refeed?.reduce((a,b)=>a.mods.refeed>b.mods.refeed?a:b);
    }

    reveal(event) {
      if (event.type === "crack") {
        if (event.returnSource == null) {
          this.#basics--;
          if (event.mineral === "pyrite") this.#gold++;
        } else this.#returns--;
        return;
      }
      if (event.capped || event.adjustment) this.#stopped = true;
      this.#counts[event.mineral] = event.count;
      this.#returns += event.returned;
      // An engine-sourced returned stone isn't necessarily another trigger.
      if (event.returned && event.mineral === "amethyst" && event.count % 3 === 0 &&
          event.effects.slice(Number(!!event.sourceId)).includes(this.#engine?.id)) {
        this.#crystals += this.#engine.mods.refeed;
      }
    }

    #next(mineral) {
      const { threshold, mods, sources, refeed } = this.#setup;
      const count = this.#counts[mineral] ?? 0;
      const next = count + 1;
      const base = { mineral, count, extra:0, jackpot:next === threshold };
      if (base.jackpot) return base;
      if (next >= RULES.refeedLimit) return null;
      const trigger = batch.deliveryTrigger(mineral, next, mods);
      const casting = mineral === "pyrite" && this.#basics && this.#gold+1 === sources.casting?.[0].bands[0].at;
      const key = sources[trigger] ? trigger : casting ? "casting" : null;
      if (key) {
        const item = sources[key][0];
        const powered = item.id === this.#motor && key === item.motorKey && mods.motor;
        const expanded = mineral === "calcite" && mods.expansion && ["press","polish"].includes(key);
        const extra = Math.min(RULES.refeedLimit-next, item.mods[key]*(powered?2:1)*(expanded?2:1));
        return { ...base, source:item.id, extra, jackpot:next < threshold && next+extra >= threshold };
      }
      if (mineral === "amethyst" && refeed && next%3 === 0 && (this.#basics || mods.resonance)) {
        const chances = Array.from({length:this.#engine.mods.refeed}, (_,i)=>
          this.#crystals+i < refeed.guaranteed ? 1 : refeed.chance);
        return { ...base, source:this.#engine.id, chances };
      }
      if (mineral === "malachite" && mods.fresh) {
        const [start,end] = sources.fresh[0].bands;
        if (next === start.at || next === end.at)
          return { ...base, source:"fresh", range:`${start.at}~${end.at-1}`, warning:next === end.at };
      }
      return null;
    }

    current() {
      if (this.#stopped || this.#basics + this.#returns <= 0) return null;
      const options = MINERALS.map(m=>this.#next(m.id)).filter(Boolean);
      return options.find(o=>o.jackpot && !o.extra) ?? options.find(o=>o.jackpot) ?? options[0] ?? null;
    }
  };
})();
if (typeof module === "object") module.exports = OreForecast;
