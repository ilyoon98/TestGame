"use strict";

const { MovingChess } = MovingChessRules;
const { EASE_OUT, SHIFT_MS, pieceMotion, capturedMotion, turnMotion, cutInMotion, cutInCombat, checkmateMotion } = MovingChessMotion;
const SIDES = { w: "백", b: "흑" };
const TURN_LABELS = { w: "WHITE TURN", b: "BLACK TURN" };
const NAMES = { k: "킹", q: "퀸", r: "룩", b: "비숍", n: "나이트", p: "폰" };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

class MovingChessView {
  #game;
  #document;
  #nodes;
  #panels = new Map();
  #tiles = new Map();
  #selected = null;
  #fieldChoice = null;
  #slotChoice = null;
  #drag = null;
  #focused = "main:52";
  #targets = [];
  #pending = null;
  #state;
  #flights = new Map();
  #bannerAnimation = null;
  #cutInAnimation = null;
  #deferredTurn = null;
  #deferredMate = null;
  #motion;

  constructor(game, document) {
    this.#game = game;
    this.#document = document;
    this.#motion = document.defaultView.matchMedia("(prefers-reduced-motion: reduce)");
    const ids = ["arena", "arena-viewport", "status-moving", "current-turn", "turn-code", "turn-overlay", "turn-banner", "combat-overlay",
      "shift-moving", "stages", "practice-opening", "effect-previews", "moving-history", "undo-moving", "restart-moving", "moving-restart", "moving-promotion",
      "moving-promotion-options", "reservation-panel", "reserve-field", "reserve-destination", "dock-targets", "end-moving-turn"];
    this.#nodes = Object.fromEntries(ids.map((id) => [id, document.getElementById(id)]));
  }

  start() {
    const { arena, "arena-viewport": viewport, "moving-restart": restart, "moving-promotion": promotion } = this.#nodes;
    arena.style.setProperty("--shift-duration", `${SHIFT_MS}ms`);
    arena.addEventListener("click", (event) => {
      const button = event.target.closest("[data-cell]");
      if (button) this.#pick(button.dataset.cell);
    });
    arena.addEventListener("focusin", (event) => {
      if (event.target.dataset.cell) this.#focus(event.target.dataset.cell);
    });
    arena.addEventListener("keydown", (event) => this.#navigate(event));
    arena.addEventListener("pointerdown", (event) => this.#startReservationDrag(event));
    arena.addEventListener("pointermove", (event) => this.#trackReservationDrag(event));
    arena.addEventListener("pointerup", (event) => this.#finishReservationDrag(event));
    arena.addEventListener("pointercancel", (event) => this.#finishReservationDrag(event));
    arena.addEventListener("lostpointercapture", (event) => this.#finishReservationDrag(event));
    const practice = this.#nodes["practice-opening"];
    practice.addEventListener("change", () => {
      this.#game.setPracticeMode(practice.checked);
      this.#render();
    });
    this.#nodes["effect-previews"].addEventListener("click", (event) => {
      const preview = event.target.closest("[data-preview]")?.dataset.preview;
      if (preview && this.#state.practiceMode) this.#previewEffect(preview);
    });
    this.#nodes["reserve-field"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-reserve-field]");
      if (!button) return;
      this.#fieldChoice = button.dataset.reserveField;
      this.#slotChoice = null;
      this.#refreshReservation();
      this.#nodes["reserve-field"].querySelector('[aria-pressed="true"]')?.focus({ preventScroll: true });
    });
    this.#nodes["reserve-destination"].addEventListener("click", (event) => {
      const button = event.target.closest("[data-reserve-slot]");
      if (!button) return;
      const value = Number(button.dataset.reserveSlot);
      this.#slotChoice = this.#slotChoice === value ? null : value;
      this.#refreshReservation();
      this.#nodes["reserve-destination"].querySelector(`[data-reserve-slot="${value}"]`)?.focus({ preventScroll: true });
    });
    this.#nodes["end-moving-turn"].addEventListener("click", () => {
      const destination = this.#draftDestination();
      if (!this.#game.endTurn(destination ? this.#fieldChoice : null, destination?.slot)) return;
      this.#cancelFlights();
      this.#resetReservation();
      this.#focusAndRender(this.#focused);
    });
    this.#nodes.stages.addEventListener("click", (event) => {
      const stage = event.target.closest("[data-open]")?.dataset.open;
      if (!stage || !this.#game.open(stage)) return;
      this.#cancelFlights();
      this.#closeCutIn();
      this.#selected = null;
      this.#render();
      const { reinforcement } = this.#state.history.at(-1);
      this.#focus(reinforcement, true);
      this.#animateOpening(reinforcement);
    });
    this.#nodes["undo-moving"].addEventListener("click", () => {
      if (!this.#game.undo()) return;
      this.#clearMoveEffects();
      this.#resetReservation();
      this.#focusAndRender(this.#focused);
    });
    this.#nodes["restart-moving"].addEventListener("click", () => {
      if (!this.#state.canUndo) return;
      restart.returnValue = "cancel";
      restart.showModal();
    });
    restart.addEventListener("close", () => {
      if (restart.returnValue !== "restart") return;
      this.#game.reset();
      this.#clearMoveEffects();
      this.#resetReservation();
      this.#focusAndRender("main:52");
    });
    promotion.addEventListener("close", () => this.#promote());
    this.#render();
    viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2;
  }

  #element(tag, classes, content = "") {
    const node = this.#document.createElement(tag);
    node.className = classes;
    node.textContent = content;
    return node;
  }

  #paintPiece(sprite, unit) {
    sprite.hidden = !unit;
    if (!unit) return;
    sprite.dataset.side = unit.side;
    sprite.dataset.kind = unit.type;
  }

  #makePiece(unit) {
    const sprite = this.#element("span", "piece-sprite");
    sprite.setAttribute("aria-hidden", "true");
    this.#paintPiece(sprite, unit);
    return sprite;
  }

  #focus(id, move = false) {
    const old = this.#tiles.get(this.#focused)?.button;
    const next = this.#tiles.get(id)?.button;
    if (!next) return;
    if (old) old.tabIndex = -1;
    this.#focused = id;
    next.tabIndex = 0;
    if (move) next.focus();
  }

  #focusAndRender(id) {
    this.#selected = null;
    this.#focused = id;
    this.#render();
    this.#focus(this.#focused, true);
  }

  #navigate(event) {
    if (event.key === "Escape") {
      if (this.#drag) {
        this.#releaseDrag(true);
        this.#refreshReservation();
        return;
      }
      this.#selected = null;
      this.#renderTiles();
      return;
    }
    const direction = ARROWS[event.key];
    const origin = this.#tiles.get(event.target.dataset.cell);
    if (!direction || !origin) return;
    event.preventDefault();
    const [dx, dy] = direction;
    const candidates = [...this.#tiles.entries()].filter(([, tile]) => dx ? tile.y === origin.y &&
      (tile.x - origin.x) * dx > 0 : tile.x === origin.x && (tile.y - origin.y) * dy > 0);
    candidates.sort(([, first], [, second]) => ((first.x - second.x) * dx + (first.y - second.y) * dy));
    if (candidates.length) this.#focus(candidates[0][0], true);
  }

  #pick(id) {
    if (this.#state.outcome) return;
    const destination = this.#targets.filter((move) => move.to === id);
    if (destination.length) {
      if (destination[0].promotion) this.#showPromotion(destination);
      else this.#play(this.#selected, destination[0]);
      return;
    }
    const canMove = this.#state.movable.includes(id);
    this.#selected = canMove && this.#selected !== id ? id : null;
    this.#focus(id);
    this.#renderTiles();
  }

  #showPromotion(choices) {
    const { "moving-promotion": dialog, "moving-promotion-options": options } = this.#nodes;
    this.#pending = { from: this.#selected, choices };
    options.replaceChildren(...choices.map(({ promotion }, index) => {
      const button = this.#element("button", "control promotion-option");
      button.type = "submit";
      button.value = promotion;
      button.autofocus = index === 0;
      button.append(this.#makePiece({ side: this.#state.turn, type: promotion }), this.#element("span", "", NAMES[promotion]));
      return button;
    }));
    dialog.returnValue = "cancel";
    dialog.showModal();
  }

  #promote() {
    if (!this.#pending) return;
    const { from, choices } = this.#pending;
    this.#pending = null;
    const value = this.#nodes["moving-promotion"].returnValue;
    const move = choices.find(({ promotion }) => promotion === value);
    if (move) this.#play(from, move);
    else this.#focus(from, true);
  }

  #play(from, move) {
    const { to, promotion, captureAt, rook } = move;
    const motions = this.#motion.matches ? [] : this.#moveOrigins(from, to, rook);
    const attacker = this.#state.pieces[from];
    const victim = captureAt && this.#state.pieces[captureAt];
    if (!this.#game.play(from, to, promotion)) return;
    this.#cancelFlights();
    this.#closeCutIn();
    if (victim) this.#showCutIn(attacker, victim);
    this.#resetReservation();
    this.#focusAndRender(to);
    if (victim) this.#positionCutIn();
    for (const [index, origin] of motions.entries()) {
      const flight = this.#animateMove(origin, index === 0 && Boolean(victim));
      if (index === 0 && victim) this.#animateCapture(captureAt, victim, flight);
    }
    if (this.#state.step === "reserve") this.#nodes["reserve-field"].firstElementChild?.focus({ preventScroll: true });
  }

  #moveOrigins(from, to, rook) {
    const world = this.#nodes.arena.getBoundingClientRect();
    const relocations = [{ from, to }];
    if (rook) relocations.push(rook);
    return relocations.map(({ from: origin, to: destination }) => {
      const active = this.#flights.get(origin)?.sprite ?? this.#tiles.get(origin).sprite;
      const { left, top } = active.getBoundingClientRect();
      return { to: destination, unit: this.#state.pieces[origin], left: left - world.left, top: top - world.top };
    });
  }

  #animateMove({ to, unit, left, top }, capture) {
    const destination = this.#tiles.get(to);
    const sprite = this.#makePiece(unit);
    const cell = this.#tiles.get("main:0").button.getBoundingClientRect().width;
    const size = destination.sprite.offsetWidth;
    const inset = (cell - size) / 2;
    const finalX = destination.x * cell + inset;
    const finalY = destination.y * cell + (cell - 2 - size) / 2;
    sprite.classList.add("flying-piece");
    sprite.style.left = `${left}px`;
    sprite.style.top = `${top}px`;
    destination.sprite.classList.add("in-flight");
    this.#nodes.arena.append(sprite);
    const flight = pieceMotion(unit.type, finalX - left, finalY - top, cell, !to.startsWith("main:"), capture);
    const animation = sprite.animate(flight.frames, { duration: flight.duration, easing: EASE_OUT });
    const clear = () => {
      sprite.remove();
      destination.sprite.classList.remove("in-flight");
      if (this.#flights.get(to)?.sprite === sprite) this.#flights.delete(to);
    };
    animation.onfinish = clear;
    this.#flights.set(to, { sprite, animation, clear });
    return flight;
  }

  #cancelFlights() {
    for (const flight of this.#flights.values()) {
      flight.animation.cancel();
      flight.clear();
    }
  }

  #clearMoveEffects() {
    this.#cancelFlights();
    this.#closeCutIn();
    for (const effect of this.#nodes.arena.querySelectorAll(".capture-burst, .captured-sprite")) effect.remove();
  }

  #previewEffect(type) {
    this.#closeCutIn();
    this.#bannerAnimation?.cancel();
    const viewport = this.#nodes["arena-viewport"];
    const rect = viewport.getBoundingClientRect();
    const visible = Math.min(rect.bottom, this.#document.documentElement.clientHeight) - Math.max(rect.top, 0);
    if (visible < Math.min(265, rect.height)) viewport.scrollIntoView({ block: "center", inline: "nearest" });
    const { turn } = this.#state;
    if (type === "mate") {
      this.#showCheckmate(turn, 0);
      return;
    }
    this.#showCutIn({ side: turn, type }, { side: turn === "w" ? "b" : "w", type: "r" });
    this.#positionCutIn();
  }

  #animateCapture(id, victim, flight) {
    const tile = this.#tiles.get(id)?.button;
    if (!tile) return;
    const { impact, duration } = flight;
    const cell = tile.getBoundingClientRect().width;
    const defeated = this.#makePiece(victim);
    defeated.classList.add("captured-sprite");
    defeated.dataset.effect = impact.name;
    tile.append(defeated);
    const delay = Math.round(duration * .8);
    const vanish = defeated.animate(capturedMotion(flight, cell),
      { delay, duration: 260, easing: EASE_OUT, fill: "both" });
    vanish.onfinish = () => defeated.remove();
    this.#pulseImpact(this.#mountImpact(tile, impact), impact, cell * .65, delay, 250);
  }

  #mountImpact(host, impact) {
    const burst = this.#element("span", `capture-burst ${impact.name}`);
    burst.dataset.effect = impact.name;
    burst.style.setProperty("--impact-color", impact.color);
    burst.setAttribute("aria-hidden", "true");
    const core = this.#element("span", "impact-core");
    const particles = impact.rays.map(() => this.#element("span", "impact-particle"));
    burst.append(core, ...particles);
    host.append(burst);
    return { burst, core, particles };
  }

  #pulseImpact({ burst, core, particles }, impact, spread, delay, duration, hold = 0) {
    const held = hold / (duration + hold);
    const timing = { delay, duration: duration + hold, fill: hold ? "forwards" : "both" };
    if (hold) burst.style.opacity = "0";
    const animation = burst.animate(hold ? [{ opacity: 1 }, { opacity: 1, offset: held, easing: EASE_OUT }, { opacity: 0 }] :
      [{ opacity: 0 }, { opacity: 1, offset: .16 }, { opacity: .85, offset: .5 }, { opacity: 0 }], timing);
    const impactScale = hold ? [{ scale: .94 }, { scale: .94, offset: held, easing: EASE_OUT }, { scale: 1.7 }] :
      [{ scale: .45 }, { scale: 1.25, offset: .38 }, { scale: 1.55 }];
    core.animate(impactScale, timing);
    for (const [index, [x, y]] of impact.rays.entries()) {
      const start = { transform: "translate(0, 0)" };
      const frames = [start];
      if (hold) frames.push({ ...start, offset: held, easing: EASE_OUT });
      frames.push({ transform: `translate(${x * spread}px, ${y * spread}px) scale(.3)` });
      particles[index].animate(frames, timing);
    }
    animation.onfinish = () => burst.remove();
  }

  #showCutIn(attacker, victim) {
    this.#bannerAnimation?.cancel();
    const overlay = this.#nodes["combat-overlay"];
    const reduced = this.#motion.matches;
    const panel = this.#element("div", "combat-cut-in");
    panel.dataset.side = attacker.side;
    panel.dataset.attacker = attacker.type;
    const stage = this.#element("div", "combat-stage");
    const scene = this.#element("div", "combat-scene");
    const attacking = this.#element("div", "combat-fighter attacker");
    const defending = this.#element("div", "combat-fighter defender");
    const striker = this.#element("div", "combat-striker");
    const active = this.#makePiece(attacker);
    const defeated = this.#makePiece(victim);
    striker.append(active);
    attacking.append(striker);
    defending.append(defeated);
    const whiteAttack = attacker.side === "w";
    scene.append(...(whiteAttack ? [attacking, defending] : [defending, attacking]));
    stage.append(scene);
    const label = (unit) => this.#element("span", "combat-piece-name", `${SIDES[unit.side]} ${NAMES[unit.type]}`);
    const names = this.#element("div", "combat-names");
    const attackerName = label(attacker);
    const victimName = label(victim);
    names.append(...(whiteAttack ? [attackerName, victimName] : [victimName, attackerName]));
    panel.append(stage, names);
    overlay.replaceChildren(panel);
    overlay.hidden = false;

    const from = active.getBoundingClientRect();
    const to = defeated.getBoundingClientRect();
    const distance = to.left - from.left;
    const range = distance - Math.sign(distance) * from.width * .42;
    const flight = pieceMotion(attacker.type, range, 0, from.width * .68, false, true);
    panel.dataset.effect = flight.impact.name;
    panel.style.setProperty("--combat-color", flight.impact.color);
    const burst = this.#mountImpact(defending, flight.impact);
    if (!reduced) {
      const combat = cutInCombat(attacker.type, flight, { distance, spriteSize: from.width, stageWidth: stage.clientWidth });
      const { hit, release, hold, duration } = combat;
      striker.animate(combat.attacker, { duration, fill: "both" });
      defeated.animate(combat.victim, { duration, fill: "both" });
      stage.animate(combat.shake, { delay: release, duration: 158 });
      if (combat.camera) scene.animate(combat.camera, { duration, fill: "both" });
      if (combat.reveal) attackerName.animate([{ opacity: 0 }, { opacity: 1 }], { delay: combat.reveal, duration: 75, fill: "both" });
      this.#animateCombatLines(scene, striker, attacker.type, combat);
      this.#pulseImpact(burst, flight.impact, from.width * .94, hit, 245, hold);
      if (attacker.type === "q") this.#animateQueenPower(attacking, defending, combat);
      if (combat.guards) this.#animateKingGuard(attacking, attacker.side, combat);
    } else {
      burst.burst.classList.add("still");
      if (attacker.type === "q") attacking.prepend(this.#element("div", "queen-aura still"));
      if (attacker.type === "k") this.#animateKingGuard(attacking, attacker.side);
    }
    const { frames, duration } = cutInMotion(attacker.side, reduced);
    const animation = panel.animate(frames, { duration, fill: "both" });
    this.#cutInAnimation = animation;
    animation.onfinish = () => this.#closeCutIn(true);
  }

  #animateCombatLines(scene, striker, type, { hit, release, hold }) {
    const lines = this.#element("div", "combat-speed-lines");
    for (const angle of [-169, -149, -133, -108, -76, -47, -23, -7, 15, 42, 69, 110, 142, 164]) {
      const line = this.#element("span", "combat-speed-line");
      line.style.rotate = `${angle}deg`;
      lines.append(line);
    }
    const flash = this.#element("div", "combat-impact-flash");
    scene.prepend(lines, flash);
    const start = hit - 165;
    const fade = release + 150 - start;
    const strike = { transform: "scale(1.06)", opacity: .9 };
    lines.animate([{ transform: "scale(.86)", opacity: 0 }, { ...strike, offset: (hit - start) / fade },
      { ...strike, offset: (release - start) / fade, easing: EASE_OUT }, { transform: "scale(1.18)", opacity: 0 }],
    { delay: start, duration: fade, fill: "both" });
    flash.animate([{ opacity: .72 }, { opacity: .72, offset: hold / (hold + 135), easing: EASE_OUT }, { opacity: 0 }],
      { delay: hit, duration: hold + 135, fill: "forwards" });
    if (type === "b" || type === "q" || type === "k") return;
    const trail = this.#element("div", "combat-motion-trail");
    trail.append(...Array.from({ length: 4 }, () => this.#element("span", "")));
    striker.prepend(trail);
    trail.animate([{ transform: "scaleX(.25)", opacity: 0 }, { transform: "scaleX(1)", opacity: .9, offset: .5 },
      { transform: "scaleX(.68)", opacity: 0 }], { delay: start, duration: 180, easing: EASE_OUT, fill: "both" });
  }

  #animateQueenPower(attacking, defending, { hit, release, hold }) {
    const halo = this.#element("div", "queen-aura");
    attacking.prepend(halo);
    const chargeDelay = 140;
    const chargeDuration = release + 175 - chargeDelay;
    const peak = { transform: "scale(1.21) rotate(45deg)", opacity: 1 };
    halo.animate([{ transform: "scale(.62) rotate(12deg)", opacity: 0, easing: EASE_OUT },
      { ...peak, offset: (hit - chargeDelay) / chargeDuration }, { ...peak, offset: (release - chargeDelay) / chargeDuration, easing: EASE_OUT },
      { transform: "scale(1.52) rotate(61deg)", opacity: 0 }], { delay: chargeDelay, duration: chargeDuration, fill: "both" });

    const spokes = this.#element("div", "queen-spokes");
    for (let angle = 0; angle < 360; angle += 45) {
      const ray = this.#element("span", "queen-spoke");
      ray.style.rotate = `${angle}deg`;
      spokes.append(ray);
    }
    const wave = this.#element("div", "queen-wave");
    defending.prepend(spokes, wave);
    const convergence = 190;
    const pulse = 160;
    const effectDuration = convergence + hold + pulse;
    const converge = { transform: "scale(.73)", opacity: 1 };
    spokes.animate([{ transform: "scale(2.2)", opacity: 0, easing: EASE_OUT },
      { ...converge, offset: convergence / effectDuration }, { ...converge, offset: (convergence + hold) / effectDuration },
      { transform: "scale(.45)", opacity: 0 }], { delay: hit - convergence, duration: effectDuration, fill: "both" });
    wave.animate([{ transform: "scale(.64)", opacity: 1, easing: EASE_OUT }, { transform: "scale(2.65)", opacity: 0 }],
      { delay: release, duration: 260, fill: "forwards" });
  }

  #animateKingGuard(attacking, side, combat) {
    const command = this.#element("div", "king-command", "왕명");
    attacking.prepend(command);
    if (combat) command.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "translateY(0)", offset: .28 },
      { opacity: 1, offset: .72 }, { opacity: 0 }], { delay: 105, duration: combat.release - 34, easing: EASE_OUT, fill: "both" });
    for (const index of [0, 1]) {
      const guard = this.#element("div", combat ? "royal-guard" : "royal-guard still");
      guard.dataset.rank = String(index + 1);
      guard.append(this.#makePiece({ side, type: "p" }));
      attacking.append(guard);
      if (combat) guard.animate(combat.guards[index], { duration: combat.duration, fill: "both" });
    }
  }

  #positionCutIn() {
    const overlay = this.#nodes["combat-overlay"];
    const bounds = overlay.getBoundingClientRect();
    const visibleTop = Math.max(bounds.top, 0);
    const visibleBottom = Math.min(bounds.bottom, this.#document.documentElement.clientHeight);
    const midpoint = visibleBottom > visibleTop ? (visibleTop + visibleBottom) / 2 - bounds.top : bounds.height / 2;
    const half = overlay.firstElementChild.offsetHeight / 2;
    overlay.style.setProperty("--cut-in-center", `${Math.max(half, Math.min(bounds.height - half, midpoint))}px`);
  }

  #closeCutIn(showNext = false) {
    if (!this.#cutInAnimation) return;
    const overlay = this.#nodes["combat-overlay"];
    this.#cutInAnimation = null;
    for (const animation of overlay.getAnimations({ subtree: true })) animation.cancel();
    overlay.hidden = true;
    overlay.replaceChildren();
    const turn = this.#deferredTurn;
    const mate = this.#deferredMate;
    this.#deferredTurn = null;
    this.#deferredMate = null;
    if (showNext && mate && this.#state.outcome?.winner === mate) this.#showCheckmate(mate, 0);
    else if (showNext && turn === this.#state.turn && !this.#state.outcome) this.#animateTurn(turn);
  }

  #showCheckmate(winner, delay) {
    const overlay = this.#nodes["combat-overlay"];
    const reduced = this.#motion.matches;
    const motion = checkmateMotion(reduced, winner);
    const panel = this.#element("div", "combat-cut-in checkmate-cut-in");
    panel.dataset.winner = winner;
    const court = this.#element("div", "mate-court");
    const seal = this.#element("div", "mate-seal");
    const defeated = this.#makePiece({ side: winner === "w" ? "b" : "w", type: "k" });
    defeated.classList.add("mate-king");
    court.append(seal, defeated);
    const verdict = this.#element("div", "mate-verdict");
    verdict.append(this.#element("strong", "mate-title", "CHECKMATE"), this.#element("span", "mate-winner", `${SIDES[winner]} 승리`));
    panel.append(court, verdict);
    overlay.replaceChildren(panel);
    overlay.hidden = false;
    const timing = { delay: reduced ? 0 : delay, duration: motion.duration, fill: "both" };
    if (reduced) {
      defeated.style.transform = motion.fallen;
    } else {
      defeated.animate(motion.king, timing);
      seal.animate(motion.seal, timing);
      verdict.animate(motion.title, timing);
    }
    const animation = panel.animate(motion.panel, timing);
    this.#cutInAnimation = animation;
    animation.onfinish = () => this.#closeCutIn();
    this.#positionCutIn();
  }

  #animateOpening(id) {
    if (this.#motion.matches) return;
    const entry = this.#panels.get(id.split(":")[0]);
    const { button } = this.#tiles.get(id);
    const cell = button.getBoundingClientRect().width;
    const offsetX = entry.x + 1.5 - 9;
    const offsetY = entry.y + 1.5 - 9;
    const dx = Math.sign(offsetX);
    const dy = Math.sign(offsetY);
    const horizontal = Math.abs(offsetX) >= Math.abs(offsetY);
    const flyX = dx * cell * (horizontal ? 6 : 2);
    const flyY = dy * cell * (horizontal ? 2 : 6);
    entry.arrival = entry.panel.animate([
      { transform: `translate(${flyX}px, ${flyY}px) rotate(${dx * 12}deg) scale(.84)`, opacity: 0 },
      { transform: `translate(${-dx * 7}px, ${-dy * 7}px) rotate(${-dx * 3}deg) scale(1.04)`, opacity: 1, offset: .72 },
      { transform: "translate(0, 0) rotate(0deg) scale(1)", opacity: 1 },
    ], { duration: 465, easing: EASE_OUT });
  }

  #animateTurn(side) {
    this.#bannerAnimation?.cancel();
    const banner = this.#nodes["turn-banner"];
    banner.dataset.side = side;
    banner.textContent = TURN_LABELS[side];
    const travel = Math.ceil((this.#nodes["turn-overlay"].clientWidth + banner.offsetWidth) / 2);
    const { frames, duration } = turnMotion(travel, this.#motion.matches);
    this.#bannerAnimation = banner.animate(frames, { duration });
  }

  #createPanel(board) {
    const stage = board.id === "main" ? "main" : board.id.slice(2);
    const panel = this.#element("div", `platform ${stage}`);
    panel.dataset.field = board.id;
    panel.setAttribute("role", "group");
    panel.setAttribute("aria-label", this.#boardName(board));
    const projection = this.#element("div", `projection ${stage}`);
    projection.setAttribute("aria-hidden", "true");
    if (stage !== "main") panel.append(this.#element("span", "platform-label", this.#boardName(board)));
    const ids = [];
    for (let index = 0; index < board.width ** 2; index += 1) {
      if (board.holes.includes(index)) continue;
      const column = index % board.width;
      const row = Math.floor(index / board.width);
      const id = `${board.id}:${index}`;
      const button = this.#element("button", "arena-tile");
      const sprite = this.#makePiece();
      const fileLabel = this.#element("span", "arena-file", row === 7 ? "abcdefgh"[column] : "");
      const rankLabel = this.#element("span", "arena-rank", board.id === "main" && column === 0 ? 8 - row : "");
      for (const node of [fileLabel, rankLabel]) node.setAttribute("aria-hidden", "true");
      button.append(sprite, fileLabel, rankLabel);
      button.dataset.cell = id;
      button.type = "button";
      button.style.gridArea = `${row + 1} / ${column + 1}`;
      panel.append(button);
      const name = `${"abcdefgh"[column]}${board.width - row}`;
      this.#tiles.set(id, { button, sprite, row, column, name: stage === "main" ? name : `${this.#boardName(board)} ${name}` });
      ids.push(id);
    }
    panel.style.setProperty("--span", board.width);
    projection.style.setProperty("--span", board.width);
    this.#nodes.arena.append(projection, panel);
    const entry = { panel, projection, ids, x: board.x, y: board.y };
    this.#panels.set(board.id, entry);
    return entry;
  }

  #boardName(board) {
    return board.id === "main" ? board.name : `${SIDES[board.id[0]]} 개방 · ${board.name}`;
  }

  #layout() {
    const boards = this.#state.boards;
    for (const [id, entry] of this.#panels) {
      if (boards.some((board) => board.id === id)) continue;
      entry.panel.remove();
      entry.projection.remove();
      for (const tile of entry.ids) this.#tiles.delete(tile);
      this.#panels.delete(id);
    }
    for (const board of boards) {
      const entry = this.#panels.get(board.id) ?? this.#createPanel(board);
      const { panel, ids } = entry;
      const dx = board.x - entry.x;
      const dy = board.y - entry.y;
      panel.style.setProperty("--x", board.x);
      panel.style.setProperty("--y", board.y);
      if (dx || dy) this.#animateDocking(entry, dx, dy);
      entry.x = board.x;
      entry.y = board.y;
      for (const id of ids) {
        const tile = this.#tiles.get(id);
        tile.x = board.x + tile.column;
        tile.y = board.y + tile.row;
      }
    }
    if (!this.#tiles.has(this.#focused)) this.#focused = "main:52";
  }

  #resetReservation() {
    this.#releaseDrag();
    this.#fieldChoice = null;
    this.#slotChoice = null;
  }

  #draftDestination() {
    const choice = this.#state.reservationOptions.find(({ id }) => id === this.#fieldChoice);
    return choice?.destinations.find(({ slot }) => slot === this.#slotChoice);
  }

  #refreshReservation() {
    this.#renderReservation();
    this.#renderProjections();
    this.#renderTiles();
  }

  #renderReservation() {
    const { step, reservationOptions } = this.#state;
    this.#nodes["reservation-panel"].hidden = step !== "reserve";
    const available = new Set(reservationOptions.map(({ id }) => id));
    for (const [id, { panel }] of this.#panels) panel.classList.toggle("can-reserve", available.has(id));
    if (step !== "reserve") {
      this.#nodes["dock-targets"].replaceChildren();
      return;
    }
    const field = this.#nodes["reserve-field"];
    const destination = this.#nodes["reserve-destination"];
    const choice = reservationOptions.find(({ id }) => id === this.#fieldChoice) ?? reservationOptions[0];
    this.#fieldChoice = choice.id;
    field.replaceChildren(...reservationOptions.map(({ id, name }) => {
      const button = this.#reservationButton(name, id === choice.id);
      button.dataset.reserveField = id;
      return button;
    }));
    destination.replaceChildren(...choice.destinations.map(({ slot, label }) => {
      const button = this.#reservationButton(label, slot === this.#slotChoice);
      button.dataset.reserveSlot = slot;
      return button;
    }));
    this.#nodes["dock-targets"].replaceChildren(...choice.destinations.map(({ slot, label, x, y }) => {
      const target = this.#element("div", "dock-target", label);
      target.dataset.dockSlot = slot;
      target.classList.toggle("chosen", slot === this.#slotChoice);
      target.style.setProperty("--x", x);
      target.style.setProperty("--y", y);
      return target;
    }));
    this.#nodes["end-moving-turn"].textContent = this.#draftDestination() ? "예약하고 턴 종료" : "그대로 턴 종료";
  }

  #reservationButton(label, pressed) {
    const button = this.#element("button", "control", label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(pressed));
    return button;
  }

  #startReservationDrag(event) {
    const panel = event.target.closest(".platform.can-reserve");
    if (event.button !== 0 || !panel || this.#drag) return;
    const id = panel.dataset.field;
    const { arena } = this.#nodes;
    const entry = this.#panels.get(id);
    const previousField = this.#fieldChoice;
    const previousSlot = this.#slotChoice;
    entry.arrival?.cancel();
    entry.docking?.cancel();
    this.#closeCutIn();
    if (this.#fieldChoice !== id) {
      this.#fieldChoice = id;
      this.#slotChoice = null;
      this.#refreshReservation();
    }
    const world = arena.getBoundingClientRect();
    const rect = panel.getBoundingClientRect();
    this.#drag = { panel, pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      left: world.left, top: world.top, centerX: rect.left + rect.width / 2 - event.clientX,
      centerY: rect.top + rect.height / 2 - event.clientY, previousField, previousSlot, ghost: null, target: null };
    arena.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  #trackReservationDrag(event) {
    const drag = this.#drag;
    if (!drag || drag.pointer !== event.pointerId) return;
    const { arena, "arena-viewport": viewport, "dock-targets": targets } = this.#nodes;
    const pointerX = event.clientX;
    const pointerY = event.clientY;
    if (!drag.ghost && Math.hypot(pointerX - drag.startX, pointerY - drag.startY) < 5) return;

    const map = viewport.getBoundingClientRect();
    const inside = pointerX >= map.left && pointerX <= map.right && pointerY >= map.top && pointerY <= map.bottom;
    if (inside && event.type === "pointermove") {
      if (pointerX - map.left < 24) viewport.scrollLeft -= 8;
      else if (map.right - pointerX < 24) viewport.scrollLeft += 8;
    }
    const world = arena.getBoundingClientRect();
    const dx = pointerX - drag.startX - (world.left - drag.left);
    const dy = pointerY - drag.startY - (world.top - drag.top);
    const at = (x, y) => [...targets.children].find((marker) => {
      const rect = marker.getBoundingClientRect();
      return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
    });
    const target = inside && (at(pointerX, pointerY) ?? at(pointerX + drag.centerX, pointerY + drag.centerY));
    if (!drag.ghost) {
      const ghost = drag.panel.cloneNode(true);
      ghost.classList.remove("can-reserve");
      ghost.classList.add("platform-drag-ghost");
      ghost.inert = true;
      ghost.setAttribute("aria-hidden", "true");
      delete ghost.dataset.field;
      drag.panel.classList.add("drag-origin");
      arena.append(ghost);
      drag.ghost = ghost;
    }
    drag.ghost.style.transform = `translate(${dx}px, ${dy}px)`;
    if (target !== drag.target) {
      drag.target?.classList.remove("receiving");
      target && target.classList.add("receiving");
      drag.target = target || null;
    }
  }

  #finishReservationDrag(event) {
    if (this.#drag?.pointer !== event.pointerId) return;
    const released = event.type === "pointerup";
    if (released && this.#drag.ghost) this.#trackReservationDrag(event);
    const target = released && this.#drag.target;
    const restore = !target && (!released || Boolean(this.#drag.ghost));
    this.#releaseDrag(restore);
    if (!target) {
      if (restore) this.#refreshReservation();
      return;
    }
    this.#slotChoice = Number(target.dataset.dockSlot);
    this.#refreshReservation();
    this.#nodes["end-moving-turn"].focus({ preventScroll: true });
  }

  #releaseDrag(restore = false) {
    const drag = this.#drag;
    if (!drag) return;
    this.#drag = null;
    const { arena } = this.#nodes;
    if (arena.hasPointerCapture(drag.pointer)) arena.releasePointerCapture(drag.pointer);
    drag.ghost?.remove();
    drag.target?.classList.remove("receiving");
    drag.panel.classList.remove("drag-origin");
    if (restore) {
      this.#fieldChoice = drag.previousField;
      this.#slotChoice = drag.previousSlot;
    }
  }

  #renderProjections() {
    const draft = this.#draftDestination();
    for (const board of this.#state.boards) {
      const { projection } = this.#panels.get(board.id);
      const selected = draft && board.id === this.#fieldChoice;
      projection.hidden = !selected && this.#state.pending?.id !== board.id;
      projection.classList.toggle("draft", Boolean(selected));
      projection.style.setProperty("--x", selected ? draft.x : board.nextX);
      projection.style.setProperty("--y", selected ? draft.y : board.nextY);
    }
  }

  #animateDocking(entry, dx, dy) {
    entry.arrival?.cancel();
    entry.docking?.cancel();
    if (this.#motion.matches) return;
    const tilt = dx === 0 ? Math.sign(dy) * 4 : Math.sign(dx) * 7;
    entry.docking = entry.panel.animate([
      { transform: "translateY(0) rotate(0deg)" },
      { transform: `translateY(-8px) rotate(${tilt}deg)`, offset: .43 },
      { transform: "translateY(0) rotate(0deg)" },
    ], { duration: SHIFT_MS, easing: EASE_OUT });
  }

  #renderTiles() {
    const { nextJoins, joins, pieces, checkedSquare, lastMove, movable, turn } = this.#state;
    this.#targets = this.#game.movesFrom(this.#selected);
    const hinted = new Map(this.#targets.map((move) => [move.to, move]));
    const current = new Set(joins);
    const upcoming = new Set(this.#draftDestination()?.joins ?? nextJoins);
    const available = new Set(movable);
    this.#nodes.arena.dataset.turn = turn;
    for (const [id, { button, sprite, name, column, row }] of this.#tiles) {
      const unit = pieces[id];
      const hint = hinted.get(id);
      const selected = id === this.#selected;
      const ready = available.has(id);
      const classes = ["arena-tile", (column + row) % 2 && "dark", selected && "selected",
        id === checkedSquare && "checked", hint && (hint.capture ? "capture" : "target"),
        (id === lastMove?.from || id === lastMove?.to) && "last", current.has(id) && "joined",
        upcoming.has(id) && "joining", ready && "movable"];
      button.className = classes.filter(Boolean).join(" ");
      button.tabIndex = id === this.#focused ? 0 : -1;
      button.setAttribute("aria-pressed", String(selected));
      button.setAttribute("aria-label", [name, unit ? `${SIDES[unit.side]} ${NAMES[unit.type]}` : "빈 칸",
        hint && "이동 가능", ready && "둘 수 있는 기물", id === checkedSquare && "체크", current.has(id) && "현재 연결",
        upcoming.has(id) && "다음 연결"].filter(Boolean).join(", "));
      this.#paintPiece(sprite, unit);
    }
  }

  #renderStages() {
    const { stages, turn } = this.#state;
    const requirements = { opening: "내 폰 손실", middle: "내 시작 기물 손실", end: "내 폰 승격" };
    this.#nodes.stages.replaceChildren(...stages.map((stage) => {
      const card = this.#element("article", `stage-card ${stage.id}`);
      const title = this.#element("h3", "", `${stage.name} · ${stage.field}`);
      const requirement = this.#element("p", "stage-rule", `${requirements[stage.id]} ${stage.target} · 증원 ${NAMES[stage.reward]}`);
      const meters = this.#element("div", "stage-meters");
      for (const side of ["w", "b"]) {
        const player = stage.players[side];
        const count = Math.min(player.count, stage.target);
        const text = player.opened ? "개방 완료" : `${count}/${stage.target}`;
        meters.append(this.#element("span", player.count >= stage.target ? "ready" : "", `${SIDES[side]} ${text}`));
      }
      const current = stage.players[turn];
      const open = this.#element("button", "control stage-open", `${SIDES[turn]} · ${stage.field} 열기`);
      open.type = "button";
      open.dataset.open = stage.id;
      open.disabled = !current.canOpen;
      card.append(title, requirement, meters, open);
      return card;
    }));
  }

  #renderStatus() {
    const { turn, outcome, checkedSquare, round, boards, step, pending, scheduledCheck } = this.#state;
    const title = outcome ? (outcome.winner ? `${SIDES[outcome.winner]} 승리 · 체크메이트` : "무승부 · 스테일메이트") :
      `${SIDES[turn]} ${step === "reserve" ? "턴 종료" : "차례"}${checkedSquare ? " · 체크" : ""}`;
    const steps = outcome ? "대국 종료" : `${round}라운드 · 개방 ${boards.length - 1}곳`;
    const line = [steps, pending && !outcome && `${pending.location} 이동 예고`, scheduledCheck && !outcome && "예고 위치에서 체크"]
      .filter(Boolean).join(" · ");
    const current = this.#nodes["current-turn"];
    const code = outcome ? "" : TURN_LABELS[turn];
    current.dataset.side = outcome ? "" : turn;
    if (this.#nodes["turn-code"].textContent !== code) this.#nodes["turn-code"].textContent = code;
    if (this.#nodes["status-moving"].textContent !== title) this.#nodes["status-moving"].textContent = title;
    if (this.#nodes["shift-moving"].textContent !== line) this.#nodes["shift-moving"].textContent = line;
  }

  #renderHistory() {
    const list = this.#nodes["moving-history"];
    const entries = this.#state.history.slice(-24);
    list.replaceChildren(...entries.map((entry) => {
      let action;
      if (entry.field) action = `${entry.field} 개방 · ${NAMES[entry.reward]} 증원`;
      else if (entry.reserved) action = `${entry.reserved} 예약 · ${entry.position}`;
      else if (entry.arrived) action = `${entry.arrived} 이동 · ${entry.position}`;
      else action = `${entry.from} ${entry.capture ? "×" : "→"} ${entry.to}${entry.promotion ? ` · ${NAMES[entry.promotion]} 승격` : ""}`;
      return this.#element("li", "", `${SIDES[entry.side]} ${action}`);
    }));
    if (!entries.length) list.append(this.#element("li", "", "첫 수를 기다리고 있습니다."));
    list.scrollTop = list.scrollHeight;
  }

  #render() {
    const previous = this.#state;
    this.#state = this.#game.snapshot();
    this.#layout();
    this.#refreshReservation();
    this.#renderStatus();
    this.#renderStages();
    this.#renderHistory();
    this.#nodes["practice-opening"].checked = this.#state.practiceMode;
    this.#nodes["effect-previews"].hidden = !this.#state.practiceMode;
    this.#nodes["undo-moving"].disabled = !this.#state.canUndo;
    if (this.#state.outcome) {
      this.#bannerAnimation?.cancel();
      const { winner } = this.#state.outcome;
      if (winner && previous?.outcome?.winner !== winner) {
        if (this.#cutInAnimation) this.#deferredMate = winner;
        else this.#showCheckmate(winner, SHIFT_MS);
      }
    } else if (previous?.turn !== this.#state.turn || previous?.outcome) {
      if (previous?.outcome) this.#closeCutIn();
      if (this.#cutInAnimation) this.#deferredTurn = this.#state.turn;
      else this.#animateTurn(this.#state.turn);
    }
  }
}

new MovingChessView(new MovingChess(), document).start();
