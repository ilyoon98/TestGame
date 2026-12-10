"use strict";

const ConveyorTimeline = (() => {
  const TIMING = Object.freeze({
    fps: 60, loadSpacing: 12, loadFall: 7, loadBounce: 5, loadHold: 12,
    frontStart: .66, gap: .061, crusher: .775, feedTicks: 19,
    pistonDrop: 7, pistonHold: 1, pistonRetract: 8,
    saleGap: 6, flightTicks: 14, tail: 34, comboTail: 94,
  });

  function loadingPose(age) {
    const fall = Math.max(0, Math.min(1, age / TIMING.loadFall));
    const bounce = Math.max(0, Math.min(1, (age - TIMING.loadFall) / TIMING.loadBounce));
    return {
      reveal: Math.min(1, Math.max(0, age / 3)),
      lift: 1 - fall * fall + .72 * bounce * (1 - bounce),
      tilt: -18 * (1 - fall) + 24 * bounce * (1 - bounce),
      offset: -TIMING.gap * .22 * (1 - fall),
    };
  }

  class ConveyorTimeline {
    #count;
    #loadedAt;
    #startAt;
    #firstCrack;
    #lastCrack;
    #cracks;
    #returns;
    #cues;
    #end;
    #speed;
    #infeed;
    #rushAt;
    #rushEnd;
    #speedup;

    constructor(events) {
      this.#count = events.filter(event => event.type === "crack" && event.returnSource == null).length;
      this.#loadedAt = (this.#count - 1) * TIMING.loadSpacing + TIMING.loadFall + TIMING.loadBounce;
      this.#startAt = this.#loadedAt + TIMING.loadHold;
      this.#infeed = TIMING.frontStart - (this.#count - 1) * TIMING.gap;
      this.#speed = TIMING.gap / TIMING.feedTicks;
      this.#firstCrack = this.#startAt + Math.ceil((TIMING.crusher - TIMING.frontStart) / this.#speed);
      this.#cracks = [];
      this.#returns = [];
      const entryToPress = Math.ceil((TIMING.crusher - this.#infeed) / this.#speed);
      const saleTicks = new Map();
      let nextReturn = this.#startAt + TIMING.feedTicks;
      let lastLaunch = -Infinity;
      let crack = 0;
      let previousMineral = null;
      let streak = 0;
      const cues = [];
      for (const [eventIndex, event] of events.entries()) {
        if (event.type === "crack") {
          if (event.returnSource == null) {
            crack = this.#firstCrack + (event.index - 1) * TIMING.feedTicks;
          } else {
            const entry = Math.max(nextReturn, saleTicks.get(event.returnSource) + 4);
            crack = entry + entryToPress;
            nextReturn = entry + TIMING.feedTicks;
            this.#returns.push({ index: event.index, entry, crack });
          }
          this.#cracks.push(crack);
          cues.push({ tick: crack, kind: "crack", event });
        } else {
          const mineral = event.destination === "common" ? null : event.mineral;
          streak = mineral === null ? 0 : mineral === previousMineral ? streak + 1 : 1;
          previousMineral = mineral;
          lastLaunch = Math.max(crack + 4, lastLaunch + TIMING.saleGap);
          cues.push({ tick: lastLaunch, kind: "launch", event, launch: lastLaunch });
          const tick = lastLaunch + TIMING.flightTicks;
          saleTicks.set(eventIndex, tick);
          cues.push({ tick, kind: "sale", event, launch: lastLaunch, streak: event.streak ?? streak });
        }
      }
      this.#lastCrack = this.#cracks.at(-1);
      this.#cues = Object.freeze(cues.sort((a, b) => a.tick - b.tick).map(Object.freeze));
      this.#rushAt = (this.#returns[0]?.crack ?? Infinity) + TIMING.feedTicks * 2;
      this.#rushEnd = this.#cues.at(-1)?.tick ?? this.#lastCrack;
      this.#speedup = Math.max(1, (this.#rushEnd - this.#rushAt) / (TIMING.fps * 4));
      const lastCombo = this.#cues.findLast(cue => cue.streak >= 2);
      this.#end = Math.max(
        this.#rushEnd + TIMING.tail,
        (lastCombo?.tick ?? -Infinity) + TIMING.comboTail,
      );
    }

    get cues() { return this.#cues; }
    get endTick() { return this.#end; }
    get loadTick() { return this.#loadedAt; }
    get moveTick() { return this.#startAt; }
    get rockCount() { return this.#count; }
    get infeed() { return this.#infeed; }

    crackTick(index) {
      return this.#cracks[index - 1];
    }

    playbackTick(tick) {
      if (this.#speedup === 1 || tick <= this.#rushAt) return tick;
      const compressedEnd = this.#rushAt + (this.#rushEnd - this.#rushAt) / this.#speedup;
      if (tick >= compressedEnd) return this.#rushEnd + tick - compressedEnd;
      return this.#rushAt + (tick - this.#rushAt) * this.#speedup;
    }

    visibleReturns(tick) {
      const rocks = [];
      for (const rock of this.#returns) {
        if (rock.entry > tick) break;
        if (rock.crack <= tick) continue;
        const age = tick - rock.entry;
        const pose = loadingPose(age);
        rocks.push({ ...pose, index: rock.index, x: this.#infeed + age * this.#speed + pose.offset });
      }
      return rocks;
    }

    frame(tick) {
      const motionTicks = Math.min(this.#lastCrack + 10, tick) - this.#startAt;
      const loadingSteps = Math.min(this.#count - 1, tick / TIMING.loadSpacing);
      const wholeSteps = Math.floor(loadingSteps);
      const step = loadingSteps - wholeSteps;
      const indexing = (wholeSteps + step * step * (3 - 2 * step)) * TIMING.gap;
      const travel = indexing + Math.max(0, motionTicks) * this.#speed;
      const phase = tick < this.#loadedAt ? "loading" : tick < this.#startAt ? "queued" :
        tick >= this.#lastCrack ? "settling" : tick >= this.crackTick(this.#count) ? "returning" : "moving";
      const cracked = this.#cracks.findLastIndex(impact => impact <= tick) + 1;
      const age = cracked > 0 ? tick - this.crackTick(cracked) : Infinity;
      const toNext = cracked < this.#cracks.length ? this.crackTick(cracked + 1) - tick : Infinity;
      const retract = Math.max(0, 1 - Math.max(0, age - TIMING.pistonHold) / TIMING.pistonRetract);
      const drop = Math.max(0, 1 - toNext / TIMING.pistonDrop);
      const piston = Math.max(retract ** 2, drop ** 3);
      const striking = age < 10;
      const kick = phase === "loading" ? Math.max(0, 1 - (tick % TIMING.loadSpacing) / 7) : 0;
      return { phase, travel, piston, striking, kick, fast: this.#speedup > 1 && tick >= this.#rushAt };
    }

    rockAt(index, tick, travel) {
      const feedAge = tick - index * TIMING.loadSpacing;
      const pose = loadingPose(feedAge);
      return {
        ...pose,
        visible: feedAge > 0 && tick < this.crackTick(index + 1),
        x: this.#infeed + travel - index * TIMING.gap + pose.offset,
      };
    }
  }

  return Object.freeze({ ConveyorTimeline, TIMING });
})();

if (typeof module === "object") module.exports = ConveyorTimeline;
