(function (root) {
  'use strict';
  const TYPES = {
    normal: ['노말','#a3aa8d','#f5f6ee','#263322'], fighting: ['격투','#c87565','#fcf2ed','#fff'],
    flying: ['비행','#94a6d5','#f1f4fc','#263858'], poison: ['독','#ac82b1','#f7f0f8','#fff'],
    ground: ['땅','#c5a76c','#faf6ec','#382c16'], rock: ['바위','#aa9c6a','#f6f4eb','#302b18'],
    bug: ['벌레','#a1b35c','#f5f8eb','#26320d'], ghost: ['고스트','#9383b7','#f4f1fa','#fff'],
    steel: ['강철','#91aaa9','#f0f5f5','#253a39'], fire: ['불꽃','#df9171','#fff3ed','#482615'],
    water: ['물','#81a8ce','#eef6fc','#203650'], grass: ['풀','#93b77d','#f1f7ed','#283b1a'],
    electric: ['전기','#d5bd61','#fcf9e9','#403715'], psychic: ['에스퍼','#d38f9e','#fcf1f4','#4c2430'],
    ice: ['얼음','#84c1c5','#eef9f8','#234244'], dragon: ['드래곤','#8c95c9','#f1f2fa','#fff'],
    dark: ['악','#9c9185','#f5f3ef','#fff'], fairy: ['페어리','#cda3c0','#fbf2f8','#47303f'],
  };
  const CATEGORIES = { physical: '물리', special: '특수', status: '변화' };
  const $ = id => document.getElementById(id);
  function applyType(element, type) {
    const [name, color, background, ink] = TYPES[type];
    element.style.setProperty('--type-color', color);
    element.style.setProperty('--type-bg', background);
    element.style.setProperty('--type-ink', ink);
    return name;
  }
  function typeBadge(type) {
    const badge = document.createElement('span');
    badge.className = 'type-badge'; badge.textContent = applyType(badge, type);
    return badge;
  }
  function moveCard(move, newest = false) {
    const card = document.createElement('li');
    card.className = `move-card${newest ? ' newest' : ''}`;
    card.dataset.moveId = move.id; card.dataset.sequence = move.sequence;
    applyType(card, move.type);
    card.innerHTML = '<div class="move-main"><div class="move-title-row"><img class="category-icon" alt=""><span class="move-name"></span></div><div class="move-meta"><span class="meta-dot" aria-hidden="true"></span><span class="category-name"></span></div></div><div class="move-right"><span class="pp"><span>PP</span><strong></strong></span><span class="sequence"></span></div>';
    const icon = card.querySelector('img');
    icon.src = `assets/categories/${move.category}.png`;
    icon.alt = ''; // Adjacent category text supplies the accessible name once.
    card.querySelector('.move-name').textContent = move.name;
    card.querySelector('.move-meta').prepend(typeBadge(move.type));
    card.querySelector('.category-name').textContent = CATEGORIES[move.category];
    card.querySelector('.pp strong').textContent = move.pp;
    card.querySelector('.sequence').textContent = String(move.sequence).padStart(2, '0');
    return card;
  }

  class QuizView {
    #motion; #effects; #resultKey = ''; #busy = false; #state = null; #playback = null;
    constructor(motion, effects = null) {
      this.#motion = motion;
      this.#effects = effects;
      $('answer-image').addEventListener('error', () => {
        $('answer-image').hidden = true; $('image-fallback').hidden = false;
      });
    }
    setBusy(value) { this.#busy = value; if (this.#state) this.#renderActions(this.#state.round); }
    renderPlayback(playback) {
      this.#playback = playback;
      if (this.#state) this.#renderActions(this.#state.round);
    }
    render(round, session, reset = false) {
      this.#state = { round, session };
      $('round-number').textContent = String(session.roundNumber).padStart(2, '0');
      $('solved-count').textContent = session.solved;
      $('pool-count').textContent = session.poolSize;
      $('reveal-count').textContent = round.revealed.length;
      $('total-count').textContent = round.totalMoves;
      if (reset) {
        this.#effects?.clear(); this.#resultKey = '';
        $('answer-card').dataset.feedback = ''; $('answer-card').dataset.outcome = '';
        $('pokemon-name').setAttribute('aria-invalid', 'false');
        $('move-list').replaceChildren(...round.revealed.map((move, index) => moveCard(move, index === round.revealed.length - 1)).reverse());
        $('pokemon-name').value = '';
        $('move-list').parentElement.scrollTop = 0;
        $('answer-image').removeAttribute('src'); $('answer-image').alt = '';
        this.showMessage('');
      }
      const finished = round.status !== 'active';
      $('mystery-display').hidden = finished;
      $('result-display').hidden = !finished;
      $('guess-content').hidden = finished;
      $('giveup-button').hidden = finished;
      $('next-button').hidden = !finished;
      if (finished) this.#renderAnswer(round);
      const misses = round.status === 'solved' ? round.attempts.slice(0, -1) : round.attempts;
      $('attempts-wrap').hidden = !misses.length;
      $('attempt-count').textContent = `${misses.length}회`;
      const tags = misses.slice(-6).map(name => {
        const tag = document.createElement('li'); tag.textContent = name; return tag;
      });
      if (misses.length > 6) {
        const tag = document.createElement('li'); tag.className = 'past-count';
        tag.textContent = `이전 ${misses.length - 6}회`; tags.unshift(tag);
      }
      $('attempt-list').replaceChildren(...tags);
      this.#renderActions(round);
    }
    #renderActions(round) {
      const active = round.status === 'active';
      const exhausted = round.revealed.length >= round.totalMoves;
      const playback = this.#playback;
      const available = active && !exhausted && Boolean(playback?.available);
      const playing = available && playback.playing;
      const paused = available && !playing;
      $('reveal-button').hidden = !paused;
      $('reveal-button').disabled = this.#busy || Boolean(playback?.busy) || !paused;
      $('giveup-button').disabled = !active;
      $('guess-button').disabled = !active;
      $('pokemon-name').disabled = !active;
      $('next-button').disabled = this.#busy;
      $('slower-button').disabled = !available || !playback.canSlowDown;
      $('faster-button').disabled = !available || !playback.canSpeedUp;
      $('playback-button').disabled = !available;
      $('playback-symbol').textContent = playing ? 'Ⅱ' : '▶';
      $('playback-label').textContent = playing ? '일시정지' : '재생';
      $('playback-button').setAttribute('aria-label', playing ? '자동 공개 일시정지' : '자동 공개 재생');
      const status = !active ? '이번 추리 종료' : exhausted ? '모든 기술 공개 완료' : playing ? '자동 공개 중' : '일시정지 상태';
      if ($('playback-status').textContent !== status) $('playback-status').textContent = status;
      $('playback-status').dataset.state = playing ? 'playing' : paused ? 'paused' : 'ended';
      $('playback-speed').textContent = `${(playback?.intervalMs ?? 1000) / 1000}초에 1개`;
      $('reveal-label').textContent = this.#busy ? '기술을 펼치는 중…' : '다음 기술 보기';
    }
    #renderAnswer(round) {
      const answer = round.answer; const solved = round.status === 'solved';
      $('result-eyebrow').textContent = solved ? '정답!' : '정답 공개';
      $('result-seal').textContent = solved ? '✓' : '미해결';
      const image = $('answer-image');
      if (image.getAttribute('src') !== answer.image) {
        image.hidden = false; $('image-fallback').hidden = true;
        image.src = answer.image; image.alt = `${answer.name} 이미지`;
      }
      $('answer-name').textContent = answer.name;
      $('answer-number').textContent = `NO. ${String(answer.id).padStart(4, '0')}`;
      $('answer-types').replaceChildren(...answer.types.map(typeBadge));
      $('result-copy').textContent = `공개 ${round.revealed.length}개 · 시도 ${round.attempts.length}회`;
      const resultKey = `${round.status}:${answer.id}`;
      if (this.#resultKey !== resultKey) {
        this.#resultKey = resultKey;
        $('answer-card').dataset.outcome = round.status;
        this.#effects?.reveal(round.status);
      }
    }
    async addMove(move, intervalMs = 1000) {
      const list = $('move-list');
      list.parentElement.scrollTop = 0;
      const previous = [...list.children];
      const positions = previous.map(card => card.getBoundingClientRect().top);
      previous.forEach(card => card.classList.remove('newest'));
      const card = moveCard(move, true);
      list.prepend(card);
      if (this.#motion.reduced || typeof card.animate !== 'function') return;
      const interval = previous.length < 2 ? 0 : Math.min(45, 220 / (previous.length - 1));
      const totalDuration = (previous.length ? (previous.length - 1) * interval + 120 : 0) + 400;
      const scale = Math.min(1, intervalMs * 0.8 / totalDuration);
      const animations = previous.map((element, index) => {
        const delta = element.getBoundingClientRect().top - positions[index];
        return element.animate([
          { transform: `translateY(${-delta}px)` }, { transform: 'translateY(0)' },
        ], { duration: 340 * scale, delay: (previous.length - 1 - index) * interval * scale, easing: 'cubic-bezier(.22,.8,.28,1)', fill: 'backwards' });
      });
      animations.push(card.animate([
        { opacity: 0, transform: 'translateX(-75px)' }, { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 400 * scale, delay: (previous.length ? (previous.length - 1) * interval + 120 : 0) * scale, easing: 'cubic-bezier(.16,.8,.25,1)', fill: 'backwards' }));
      await Promise.allSettled(animations.map(animation => animation.finished));
    }
    showMessage(message, kind = 'neutral') {
      $('feedback').textContent = message; $('feedback').dataset.kind = kind;
      $('feedback').hidden = !message;
    }
    showGuessFeedback(kind, message) {
      this.#effects?.clear();
      $('answer-card').dataset.feedback = kind;
      $('pokemon-name').setAttribute('aria-invalid', ['wrong', 'invalid-name', 'empty'].includes(kind) ? 'true' : 'false');
      if (kind === 'wrong') this.#effects?.wrong();
      this.showMessage(message, kind);
    }
    clearGuessFeedback() {
      if (this.#state?.round.status !== 'active') return;
      this.#effects?.clear(); $('answer-card').dataset.feedback = '';
      $('pokemon-name').setAttribute('aria-invalid', 'false'); this.showMessage('');
    }
    announce(message) { $('announcement').textContent = message; }
  }
  root.PokeQuizView = { QuizView, TYPES, CATEGORIES };
})(globalThis);
