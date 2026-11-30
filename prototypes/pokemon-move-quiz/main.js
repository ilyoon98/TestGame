globalThis.startPokemonQuiz = function startPokemonQuiz(quizData, nameData) {
  'use strict';
  const { MoveOrderPolicy, PokemonNameCatalog, QuizRound, QuizSession, seededRandom } = PokeQuizDomain;
  const { RevealPlayback } = PokeQuizPlayback;
  const { AnswerEffects } = PokeQuizEffects;
  const { QuizView } = PokeQuizView;
  const $ = id => document.getElementById(id);

  function createGameServices(data, seed, motion, scheduler, revealNext) {
    const order = new MoveOrderPolicy();
    const names = new PokemonNameCatalog(nameData.pokemon);
    const session = new QuizSession(data.pokemon, seededRandom(seed), pokemon => new QuizRound(pokemon, data.moves, order, names));
    const effects = new AnswerEffects($('answer-card'), $('answer-image'), motion);
    const view = new QuizView(motion, effects);
    const playback = new RevealPlayback(scheduler, revealNext, state => view.renderPlayback(state), () => {
      view.showMessage('공개를 중단했습니다. ▶로 다시 시도해 주세요.');
    });
    return { session, view, playback };
  }

  const seed = new URLSearchParams(location.search).get('seed') ?? String(Date.now());
  const { session, view, playback } = createGameServices(quizData, seed, {
    get reduced() { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; },
  }, {
    after: (delay, callback) => window.setTimeout(callback, delay),
    cancel: timer => window.clearTimeout(timer),
    now: () => performance.now(),
  }, revealNext);
  let round; let busy = false;
  function render(reset = false) { view.render(round.snapshot(), session.snapshot(), reset); }
  function nextRound(focus = false) {
    round = session.next(); round.reveal(); render(true);
    const snapshot = round.snapshot();
    playback.reset(snapshot.revealed.length < snapshot.totalMoves);
    view.announce(`${session.snapshot().roundNumber}번째 문제. 첫 기술 ${round.snapshot().revealed[0].name} 공개.`);
    if (focus) $('playback-button').focus();
  }
  function finish() {
    playback.stop(); session.complete(); render();
    const snapshot = round.snapshot();
    view.announce(`${snapshot.status === 'solved' ? '정답입니다.' : '정답을 공개합니다.'} ${snapshot.answer.name}.`);
    $('next-button').focus();
  }
  async function revealNext() {
    const move = round.reveal(); if (!move) return false;
    busy = true; view.setBusy(true);
    try {
      await view.addMove(move, playback.snapshot().intervalMs);
      render();
      if (round.snapshot().status === 'active') {
        view.announce(`${move.sequence}번째 기술, ${move.name}. ${PokeQuizView.TYPES[move.type][0]} 타입, ${PokeQuizView.CATEGORIES[move.category]}, PP ${move.pp}.`);
      }
      const snapshot = round.snapshot();
      return snapshot.status === 'active' && snapshot.revealed.length < snapshot.totalMoves;
    } finally { busy = false; view.setBusy(false); }
  }
  $('reveal-button').addEventListener('click', () => { void playback.step(); });
  $('slower-button').addEventListener('click', () => playback.slower());
  $('faster-button').addEventListener('click', () => playback.faster());
  $('playback-button').addEventListener('click', () => {
    if (playback.snapshot().playing) playback.pause();
    else playback.resume();
  });
  $('pokemon-name').addEventListener('focus', () => playback.pause());
  $('pokemon-name').addEventListener('input', () => view.clearGuessFeedback());
  document.addEventListener('visibilitychange', () => { if (document.hidden) playback.pause(); });
  $('guess-form').addEventListener('submit', event => {
    event.preventDefault();
    if (round.snapshot().status !== 'active') return;
    const result = round.guess($('pokemon-name').value);
    if (result.kind === 'correct') {
      view.showMessage(''); finish(); return;
    }
    const messages = {
      wrong: '틀렸어요.',
      'invalid-name': '그런 포켓몬은 없어요.',
      empty: '이름을 입력해 주세요.',
      duplicate: '이미 입력한 포켓몬이에요.',
    };
    if (messages[result.kind]) { render(); view.showGuessFeedback(result.kind, messages[result.kind]); }
    $('pokemon-name').focus();
    if (result.kind === 'wrong') $('pokemon-name').select();
  });
  const giveupDialog = $('giveup-dialog');
  let giveupWasPlaying = false; let giveupConfirmed = false;
  $('giveup-button').addEventListener('click', () => {
    if (round.snapshot().status !== 'active' || giveupDialog.open) return;
    giveupWasPlaying = playback.snapshot().playing; giveupConfirmed = false;
    playback.pause(); giveupDialog.showModal();
  });
  $('cancel-giveup-button').addEventListener('click', () => giveupDialog.close());
  $('confirm-giveup-button').addEventListener('click', () => {
    if (!giveupDialog.open || !round.giveUp()) return;
    giveupConfirmed = true; giveupDialog.close(); view.showMessage(''); finish();
  });
  giveupDialog.addEventListener('close', () => {
    if (!giveupConfirmed && giveupWasPlaying && round.snapshot().status === 'active' && !document.hidden) playback.resume();
    giveupWasPlaying = false;
  });
  function closeOnBackdrop(dialog, event) {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  }
  giveupDialog.addEventListener('click', event => closeOnBackdrop(giveupDialog, event));
  $('next-button').addEventListener('click', () => { if (!busy) nextRound(true); });

  for (const [button, dialogId] of [['help-button', 'help-dialog'], ['credits-button', 'credits-dialog']]) {
    const dialog = $(dialogId);
    $(button).addEventListener('click', () => { playback.pause(); dialog.showModal(); });
    dialog.querySelectorAll('.dialog-close').forEach(close => close.addEventListener('click', () => dialog.close()));
    dialog.addEventListener('click', event => closeOnBackdrop(dialog, event));
  }
  nextRound();
};
