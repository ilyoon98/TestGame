(function (root) {
  'use strict';
  const RESULTS = {
    solved: {
      card: [{ boxShadow: '0 0 0 0 #4e9c5b00' }, { boxShadow: '0 0 0 9px #4e9c5b40', offset: 0.45 }, { boxShadow: '0 0 0 18px #4e9c5b00' }],
      image: [{ opacity: 0, transform: 'translateY(24px) scale(.65) rotate(-7deg)' }, { opacity: 1, transform: 'translateY(-5px) scale(1.06) rotate(2deg)', offset: 0.7 }, { opacity: 1, transform: 'none' }],
      duration: 700,
    },
    'given-up': {
      card: [{ opacity: 0.75, transform: 'translateY(-5px) rotate(-1deg)' }, { opacity: 1, transform: 'translateY(3px) rotate(.4deg)', offset: 0.65 }, { opacity: 1, transform: 'none' }],
      image: [{ opacity: 0, filter: 'grayscale(1)', transform: 'translateY(-14px) scale(.96)' }, { opacity: 0.8, filter: 'grayscale(.65)', transform: 'none' }],
      duration: 650,
    },
  };
  class AnswerEffects {
    #card; #image; #motion; #animations = new Set();
    constructor(card, image, motion) { this.#card = card; this.#image = image; this.#motion = motion; }
    #animate(element, frames, options) {
      if (this.#motion.reduced || typeof element.animate !== 'function') return;
      const animation = element.animate(frames, options);
      this.#animations.add(animation);
      animation.finished.then(() => this.#animations.delete(animation), () => this.#animations.delete(animation));
    }
    clear() {
      for (const animation of this.#animations) animation.cancel();
      this.#animations.clear(); this.#card.dataset.feedback = ''; this.#card.dataset.outcome = '';
    }
    wrong() {
      this.clear(); this.#card.dataset.feedback = 'wrong';
      this.#animate(this.#card, [0,-9,8,-6,4,0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-out' });
    }
    reveal(kind) {
      const effect = RESULTS[kind];
      if (!effect) return;
      this.clear(); this.#card.dataset.outcome = kind;
      this.#animate(this.#card, effect.card, { duration: effect.duration, easing: 'ease-out' });
      this.#animate(this.#image, effect.image, { duration: effect.duration, easing: 'cubic-bezier(.2,.8,.25,1)' });
    }
  }
  const api = { AnswerEffects };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PokeQuizEffects = api;
})(globalThis);
