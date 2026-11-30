(function (root) {
  'use strict';
  const REVEAL_INTERVALS = Object.freeze([500, 1000, 1500, 2000, 3000]);

  class RevealPlayback {
    #scheduler; #reveal; #onChange; #onError;
    #speed = 1; #playing = false; #available = false; #busy = false;
    #timer = null; #timerVersion = 0; #generation = 0; #lastStart = 0;

    constructor(scheduler, revealNext, onChange = () => {}, onError = () => {}) {
      this.#scheduler = scheduler; this.#reveal = revealNext;
      this.#onChange = onChange; this.#onError = onError;
    }

    reset(available = true) {
      this.#clearTimer(); this.#generation++;
      this.#available = available; this.#playing = available; this.#busy = false;
      this.#lastStart = this.#scheduler.now();
      this.#notify(); this.#schedule();
    }

    pause() {
      if (!this.#playing) return;
      this.#playing = false; this.#clearTimer(); this.#notify();
    }

    resume() {
      if (this.#playing || !this.#available) return;
      this.#playing = true; this.#lastStart = this.#scheduler.now();
      this.#notify(); this.#schedule();
    }

    slower() { this.#changeSpeed(1); }
    faster() { this.#changeSpeed(-1); }
    #changeSpeed(direction) {
      const index = Math.max(0, Math.min(REVEAL_INTERVALS.length - 1, this.#speed + direction));
      if (index === this.#speed || !this.#available) return;
      this.#speed = index; this.#clearTimer(); this.#notify(); this.#schedule();
    }

    step() {
      if (this.#playing) return Promise.resolve(false);
      return this.#advance();
    }

    stop() {
      this.#clearTimer(); this.#generation++;
      this.#available = false; this.#playing = false; this.#busy = false;
      this.#notify();
    }

    snapshot() {
      return {
        playing: this.#playing, available: this.#available, busy: this.#busy,
        intervalMs: REVEAL_INTERVALS[this.#speed],
        canSlowDown: this.#available && this.#speed < REVEAL_INTERVALS.length - 1,
        canSpeedUp: this.#available && this.#speed > 0,
      };
    }

    #notify() { this.#onChange(this.snapshot()); }
    #clearTimer() {
      if (this.#timer !== null) this.#scheduler.cancel(this.#timer);
      this.#timer = null; this.#timerVersion++;
    }
    #schedule() {
      if (!this.#playing || !this.#available || this.#busy || this.#timer !== null) return;
      const version = ++this.#timerVersion;
      const delay = Math.max(0, REVEAL_INTERVALS[this.#speed] - (this.#scheduler.now() - this.#lastStart));
      this.#timer = this.#scheduler.after(delay, () => {
        if (version !== this.#timerVersion) return;
        this.#timer = null;
        void this.#advance();
      });
    }
    async #advance() {
      if (!this.#available || this.#busy) return false;
      this.#clearTimer();
      const generation = this.#generation;
      this.#busy = true; this.#lastStart = this.#scheduler.now(); this.#notify();
      try {
        const more = await this.#reveal();
        if (generation !== this.#generation) return false;
        this.#available = Boolean(more);
        if (!more) this.#playing = false;
        return true;
      } catch (error) {
        if (generation === this.#generation) {
          this.#playing = false; this.#onError(error);
        }
        return false;
      } finally {
        if (generation === this.#generation) {
          this.#busy = false; this.#notify(); this.#schedule();
        }
      }
    }
  }
  const api = { RevealPlayback, REVEAL_INTERVALS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokeQuizPlayback = api;
})(globalThis);
