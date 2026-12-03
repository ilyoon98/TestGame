"use strict";

const WARM_MS = 1800;
const WARM_WINDOW = [0.36, 0.76];

const stages = {
  consult: { id: "reception", step: 0 },
  plan: { id: "reception", step: 0 },
  care: { id: "care", step: 1 },
  result: { id: "checkout", step: 2 },
  paid: { id: "checkout", step: 2 },
  closed: { id: "closed", step: 2 },
};

const expressions = {
  delighted: { art: "momo-delighted.png", alt: "눈을 접어 환하게 웃는 모모" },
  calm: { alt: "차분한 표정으로 카운터 앞에 선 모모" },
  thoughtful: { art: "momo-thoughtful.png", alt: "눈썹을 살짝 들어 아쉬운 표정을 짓는 모모" },
};

const sceneControl = (label, className, x, y, index = 0) =>
  `<button type="button" class="scene-control ${className}" style="--x:${x}%;--y:${y}%" data-action-index="${index}" aria-label="${label}"><span aria-hidden="true"></span></button>`;

const locationStyle = ({ x, y }) => `--x:${x}%;--y:${y}%`;
const toolSymbols = { hand: "✋", herb: "♧", lighter: "", clipper: "✂", sponge: "▧", rinse: "↟", dryer: "≋" };

const pathLine = (start, end, extra = "") => {
  const dx = end.x - start.x;
  const dy = (end.y - start.y) / ILLUSTRATION_ASPECT;
  const style = `${locationStyle(start)};--length:${Math.hypot(dx, dy)}%;--angle:${Math.atan2(dy, dx)}rad`;
  return `<span class="brush-guide ${extra}" style="${style}" aria-hidden="true"></span>`;
};

const toolScene = (route, index, scent) => {
  const { start, targets, tool, label, circle } = route;
  const caption = tool === "herb" ? scents[scent].label : label;
  const points = targets.slice(0, circle ? -1 : targets.length);
  const guide = circle
    ? `<span class="tool-circle" style="${locationStyle(circle)};--diameter:${circle.diameter}%" aria-hidden="true"></span>`
    : targets.map((end, position) => pathLine(targets[position - 1] ?? start, end, "tool-line")).join("");
  return `${guide}
    ${points.map((target, position) => `<span class="tool-target ${position === 0 ? "tool-next" : ""}"
      style="${locationStyle(target)}" data-tool-target="${position}" aria-hidden="true"></span>`).join("")}
    <button type="button" class="scene-control tool-control${circle ? " circular-tool" : ""}" style="${locationStyle(start)}"
      data-tool="${tool}" data-action-index="${index}" aria-label="${caption}">
      <span class="tool-icon" aria-hidden="true">${toolSymbols[tool]}</span>
      <small class="tool-name" aria-hidden="true">${caption}</small>
    </button>`;
};

const treatmentSurface = (service, progress) => {
  if (service.surface === "foam") {
    return service.routes[progress].targets.map((target, index) => `<span class="soap-cluster ${progress ? "" : "before-soap"}"
      style="${locationStyle(target)}" data-treatment-step="${progress}" data-treatment-point="${index}" aria-hidden="true"><i></i><i></i><i></i></span>`).join("");
  }
  if (service.surface === "moisture") {
    return service.routes.slice(progress).map((route, group) => route.targets.map((target, index) =>
      `<span class="wet-drop" style="${locationStyle(target)}" data-treatment-step="${group + progress}" data-treatment-point="${index}" aria-hidden="true"></span>`).join("")).join("");
  }
  return "";
};

const guestReview = (name, { rating, reply }) => `<section class="review" aria-labelledby="review-title">
  <div class="review-header">
    <h3 id="review-title">${escapeModLabel(name)}의 리뷰</h3>
    <span class="rating" aria-label="5점 만점에 ${rating}점" role="img">
      <span aria-hidden="true">${"★".repeat(rating)}<span class="unfilled-stars">${"☆".repeat(5 - rating)}</span></span>
      <span class="rating-value" aria-hidden="true">${rating}/5</span>
    </span>
  </div>
  <p>“${reply}”</p>
</section>`;

const strokeScene = ({ start, end }, title) => {
  return `${pathLine(start, end)}
    <div class="brush-target" style="--x:${end.x}%;--y:${end.y}%" aria-hidden="true"></div>
    ${sceneControl(title, "brush", start.x, start.y)}`;
};

const actionButton = (label, action, disabled = false) =>
  `<button class="primary" type="button" data-action="${action}" ${disabled ? "disabled" : ""}>${label}<span aria-hidden="true">→</span></button>`;

const planStrip = (plan, active = -1) => `<ol class="course-strip" aria-label="선택한 순서">
  ${[0, 1].map((index) => {
    const item = services[plan[index]];
    const state = index === active ? "active" : index < active ? "complete" : "";
    return `<li class="${state} ${item ? "" : "empty"}"><span>${index < active ? "✓" : index + 1}</span>${item?.title ?? "관리 선택"}</li>`;
  }).join("")}
</ol>`;

class SalonScreen {
  #salon = new SalonDay(seededRandom(crypto.getRandomValues(new Uint32Array(1))[0]));
  #panel = document.querySelector("#panel");
  #scene = document.querySelector("#scene");
  #portrait = document.querySelector("#portrait");
  #status = document.querySelector("#status");
  #wallet = document.querySelector("#wallet");
  #dayStatus = document.querySelector("#day-status");
  #receptionScene = document.querySelector("#reception-scene");
  #roomArt = document.querySelector("#room-art");
  #roomFront = document.querySelector("#room-front");
  #counterFront = document.querySelector(".counter-front");
  #guestArt = document.querySelector("#guest-art");
  #standing = document.querySelector(".standing-guest");
  #standingOutfit = document.querySelector("#standing-outfit");
  #expressionArt = document.querySelector("#expression-art");
  #courseScene = document.querySelector("#course-scene");
  #courseArt = document.querySelector("#course-art");
  #courseUnder = document.querySelector("#course-under");
  #courseOver = document.querySelector("#course-over");
  #speech = new SpeechBubble();
  #coins = new AtlasPlayer(document.querySelector("#coin-fx"));
  #flameCanvas = document.querySelector("#aroma-fx");
  #flame = new AtlasPlayer(this.#flameCanvas);
  #mods = new ModLibrary();
  #litScent = "";
  #gesture = null;

  get #visit() { return this.#salon.visit; }

  constructor() {
    this.#panel.addEventListener("click", (event) => this.#press(event));
    this.#scene.addEventListener("pointerdown", (event) => this.#startGesture(event));
    this.#scene.addEventListener("pointermove", (event) => this.#moveGesture(event));
    this.#scene.addEventListener("pointerup", (event) => this.#releaseGesture(event));
    this.#scene.addEventListener("pointercancel", () => this.#stopGesture());
    this.#scene.addEventListener("lostpointercapture", () => this.#stopGesture());
    this.#scene.addEventListener("click", (event) => this.#actionClick(event));
    new ModControls(this.#mods, (packs, selected) => {
      this.#salon.configureMods(packs, selected);
      if (!this.#salon.closed && ["consult", "plan"].includes(this.#visit.phase)) this.#render();
      this.#mods.releaseUnused(this.#visit.guest.mod);
    });
    this.#render();
  }

  #press(event) {
    const button = event.target.closest("button");
    if (!button || button.disabled) return;
    if (button.dataset.service) {
      const id = button.dataset.service;
      this.#visit.toggle(id);
      this.#render();
      this.#panel.querySelector(`[data-service="${id}"]`).focus({ preventScroll: true });
      this.#status.textContent = `${this.#visit.plan.length} / 2개 선택`;
      return;
    }
    if (button.dataset.scent) {
      const id = button.dataset.scent;
      this.#visit.selectScent(id);
      this.#render();
      this.#panel.querySelector(`[data-scent="${id}"]`).focus({ preventScroll: true });
      return;
    }
    switch (button.dataset.action) {
      case "plan": this.#visit.startPlanning(); break;
      case "care": this.#visit.startCare(); break;
      case "continue": this.#visit.advance(); break;
      case "pay": {
        const previous = this.#salon.balance;
        const amount = this.#salon.pay();
        if (!amount) return;
        this.#render(true);
        this.#animatePayment(previous, amount);
        return;
      }
      case "finish-visit":
        this.#coins.stop();
        this.#salon.finishVisit();
        break;
      case "next-day":
        this.#salon.startNextDay();
        break;
      default: return;
    }
    this.#render(true);
  }

  #render(focusTitle = false) {
    const phase = this.#salon.closed ? "closed" : this.#visit.phase;
    const stage = stages[phase];
    this.#dayStatus.textContent = this.#salon.closed
      ? `${this.#salon.day}일차 · 영업 종료`
      : `${this.#salon.day}일차 · 손님 ${this.#salon.guestNumber}/${this.#salon.guestTotal}`;
    this.#wallet.textContent = `${this.#salon.balance} 코인`;
    for (const step of document.querySelectorAll("[data-step]")) {
      const index = Number(step.dataset.step);
      step.classList.toggle("passed", index < stage.step);
      if (index === stage.step) step.setAttribute("aria-current", "step");
      else step.removeAttribute("aria-current");
    }
    const views = {
      consult: () => this.#consultView(),
      plan: () => this.#planView(),
      care: () => this.#careView(),
      result: () => this.#resultView(false),
      paid: () => this.#resultView(true),
      closed: () => this.#closingView(),
    };
    this.#panel.innerHTML = views[phase]();
    this.#renderArt(stage.id);
    this.#scene.innerHTML = this.#sceneView();
    this.#updateFeedback(stage.id);
    this.#mods.releaseUnused(this.#visit.guest.mod);
    if (focusTitle) this.#panel.querySelector("h2").focus();
  }

  #renderArt(stage) {
    this.#portrait.dataset.stage = stage;
    const care = stage === "care";
    this.#receptionScene.hidden = care;
    this.#courseScene.hidden = !care;
    this.#standing.hidden = stage === "closed";
    const guest = this.#visit.guest;
    document.querySelector("#guest-name").textContent = stage === "closed" ? "달잎 관리실" : guest.name;
    const caption = document.querySelector("#guest-note");
    if (care) {
      const service = this.#visit.service;
      const layers = guest.mod?.courses[this.#visit.current]?.layers ?? {};
      const base = Object.hasOwn(layers, "base") ? layers.base
        : Object.hasOwn(layers, "background") ? null : { src: "assets/" + service.art };
      renderArtLayers(this.#courseUnder, [["background", layers.background]]);
      configureArtImage(this.#courseArt, base);
      this.#courseArt.alt = service.alt;
      renderArtLayers(this.#courseOver, courseSlots.slice(2).map((slot) => [slot, layers[slot]]));
      caption.textContent = `${this.#visit.index + 1} / 2 · ${service.title}`;
      return;
    }

    const room = stage === "closed" ? {} : {
      ...guest.mod?.scenes.reception,
      ...(stage === "checkout" ? guest.mod?.scenes.checkout : {}),
    };
    configureArtImage(this.#roomArt, Object.hasOwn(room, "background") ? room.background : { src: "assets/counter-room.png" });
    this.#counterFront.hidden = Object.hasOwn(room, "background") || Object.hasOwn(room, "foreground");
    renderArtLayers(this.#roomFront, [["foreground", room.foreground]]);

    const expression = stage === "checkout" ? this.#visit.result.expression : "";
    const art = expressions[expression];
    const outfit = guest.mod?.portrait ?? {};
    const hasCustomBody = Object.hasOwn(outfit, "body");
    const hasCustomFace = Object.hasOwn(outfit.expressions ?? {}, expression);
    this.#standing.dataset.appearance = hasCustomBody ? "custom" : guest.appearance;
    this.#guestArt.alt = art && !hasCustomFace && !hasCustomBody
      ? art.alt.replace("모모", guest.name) : `카운터 앞에 선 ${guest.name}`;
    configureArtImage(this.#guestArt, hasCustomBody ? outfit.body : defaultBody);
    this.#expressionArt.toggleAttribute("data-custom-face", hasCustomFace);
    configureArtImage(this.#expressionArt, hasCustomFace ? outfit.expressions[expression]
      : !hasCustomBody && art?.art ? { src: "assets/" + art.art } : null);
    renderArtLayers(this.#standingOutfit, outfitSlots.map((slot) => [slot, outfit[slot]]));
    caption.textContent = stage === "closed" ? "영업 종료" : stage === "checkout" ? "관리 완료" : guest.role;
  }

  #updateFeedback(stage) {
    const { guest, finished, request, service, scent } = this.#visit;
    if (stage === "reception") this.#speech.show(guest.name, request);
    else if (stage === "care" && finished) this.#speech.show(guest.name, this.#visit.reply);
    else this.#speech.hide();

    const flame = stage === "care" && finished && service.needsScent ? scent : "";
    if (flame === this.#litScent) return;
    this.#litScent = flame;
    if (flame) {
      const wick = service.routes.at(-1).targets.at(-1);
      this.#flameCanvas.style.setProperty("--flame-x", wick.x + "%");
      this.#flameCanvas.style.setProperty("--flame-y", wick.y + 0.5 + "%");
      this.#flame.play(flameSheets[flame]);
    } else this.#flame.stop();
  }

  #consultView() {
    const day = this.#salon.day;
    const unlocks = this.#salon.serviceIds.filter((id) => services[id].day === day);
    const news = day > 1 && this.#salon.guestNumber === 1 && unlocks.length
      ? `<p class="unlock-note">오늘부터 ${unlocks.map((id) => services[id].title).join(", ")} 코스를 이용할 수 있어요.</p>`
      : "";
    return `<h2 id="stage-title" tabindex="-1">${escapeModLabel(this.#visit.guest.name)} 손님이 찾아왔어요</h2>
      <p class="hint">손님의 부탁을 듣고 맞는 관리를 골라요.</p>${news}
      <div class="actions">${actionButton("코스 고르기", "plan")}</div>`;
  }

  #closingView() {
    return `<h2 id="stage-title" tabindex="-1">${this.#salon.day}일차 마감</h2>
      <div class="receipt">
        <div><span>오늘의 손님</span><strong>${this.#salon.guestTotal}명</strong></div>
        <div class="total"><span>오늘 받은 금액</span><strong>${this.#salon.earnings} 코인</strong></div>
      </div>
      <div class="actions">${actionButton(`${this.#salon.day + 1}일차 시작`, "next-day")}</div>`;
  }

  #planView() {
    const plan = this.#visit.plan;
    return `<h2 id="stage-title" tabindex="-1">코스 짜기</h2>
      <p class="hint">관리 두 개를 진행할 순서대로 골라요.</p>
      ${planStrip(plan)}
      <div class="service-list">${this.#salon.serviceIds.map((id) => {
        const item = services[id];
        const selected = plan.indexOf(id);
        return `<button type="button" class="service" data-service="${id}" aria-pressed="${selected >= 0}"
          ${selected < 0 && plan.length === 2 ? "disabled" : ""}>
          <span class="service-icon" aria-hidden="true">${item.symbol}</span>
          <span><strong>${item.title}</strong><small>${item.detail}</small></span>
          <span class="service-order" aria-hidden="true">${selected < 0 ? "+" : selected + 1}</span>
        </button>`;
      }).join("")}</div>
      <div class="actions">${actionButton("관리 시작", "care", plan.length < 2)}</div>`;
  }

  #careView() {
    const { service: item, plan, index, finished, progress, scent } = this.#visit;
    const route = item.input === "route" && !finished && (!item.needsScent || scent) ? this.#visit.route : null;
    const scentPicker = item.needsScent && !finished && progress === 0 ? `<div class="scents" aria-label="향 선택">
      ${Object.entries(scents).map(([id, value]) => `<button type="button" data-scent="${id}" aria-pressed="${scent === id}">
        <strong>${value.label}</strong><small>${value.detail}</small>
      </button>`).join("")}</div>` : "";
    return `${planStrip(plan, index)}
      <h2 id="stage-title" tabindex="-1">${item.title}</h2>
      ${finished ? '<p class="hint">관리를 마쳤어요.</p>' : `<p class="hint" id="care-instruction">${item.instruction}</p>`}
      ${scentPicker}
      ${item.needsScent && !finished && progress > 0 ? `<p class="used-scent">넣은 재료 · ${scents[scent].label}</p>` : ""}
      ${route ? `<p class="tool-instruction">${route.circle ? `<strong class="route-region">${route.label}</strong>` : ""}
        <span id="tool-instruction">${route.guide}</span></p>` : ""}
      <div class="progress">
        <label for="care-progress">${item.unit}</label><output>${progress} / ${item.count}</output>
        <progress id="care-progress" value="${progress}" max="${item.count}"></progress>
      </div>
      ${finished ? `<div class="actions">${actionButton(index === 0 ? "다음 관리" : "정산하러 가기", "continue")}</div>` : ""}
      ${!finished && (!item.needsScent || scent)
        ? '<p class="keyboard-help">키보드는 그림 속 표시로 이동한 뒤 Enter를 눌러요.</p>' : ""}`;
  }

  #sceneView() {
    if (this.#visit.phase !== "care" || this.#salon.closed) return "";
    const { service: item, scent, finished } = this.#visit;
    if (item.needsScent && finished) {
      const bowl = item.routes[0].targets.at(-1);
      return `<div class="aroma-mist" style="${locationStyle(bowl)}" aria-hidden="true"><i></i><i></i><i></i></div>`;
    }
    if (finished || (item.needsScent && !scent)) return "";
    if (item.input === "route") {
      return treatmentSurface(item, this.#visit.progress) + toolScene(this.#visit.route, this.#visit.progress, scent);
    }
    if (item.input === "stroke") return strokeScene(this.#visit.stroke, item.title);
    return item.spots.map((spot, index) => this.#visit.hasCompleted(index)
      ? `<div class="scene-done" style="--x:${spot.x}%;--y:${spot.y}%" aria-hidden="true">✓</div>`
      : sceneControl(spot.label, item.input, spot.x, spot.y, index)).join("");
  }

  #resultView(paid) {
    const result = this.#visit.result;
    const course = paid ? "" : `<div class="${result.bonus ? "course-harmony" : ""}">${planStrip(this.#visit.plan, 2)}</div>`;
    return `<h2 id="stage-title" tabindex="-1">${paid ? "결제 완료" : "오늘의 정산"}</h2>
      <p class="result-tag">${result.title}</p>
      ${course}
      <p class="hint">${result.detail}</p>
      ${guestReview(this.#visit.guest.name, result)}
      <div class="receipt">
        <div><span>관리비</span><strong>${BASIC_PAYMENT} 코인</strong></div>
        <div><span>궁합 보너스</span><strong>+${result.bonus} 코인</strong></div>
        <div class="total"><span>${paid ? "받은 금액" : "받을 금액"}</span>
          <strong>${BASIC_PAYMENT + result.bonus} 코인</strong></div>
      </div>
      <div class="actions">${actionButton(paid ? (this.#salon.isLastGuest ? "하루 마감" : "다음 손님") : "코인 받기", paid ? "finish-visit" : "pay")}</div>`;
  }

  #startGesture(event) {
    const button = event.target.closest("[data-action-index]");
    if (!button || !event.isPrimary || event.button !== 0 || this.#gesture) return;
    const { input } = this.#visit.service;
    if (input === "tap") return;
    event.preventDefault();
    button.focus({ preventScroll: true });
    button.setPointerCapture(event.pointerId);
    const gesture = { button, id: event.pointerId, frame: 0, ready: false };
    this.#gesture = gesture;
    if (input === "stroke") {
      this.#scene.classList.add("brushing");
      return;
    }
    if (input === "route") {
      gesture.tool = new ToolGesture(this.#visit.route.targets, this.#pointerPosition(event));
      this.#scene.classList.add("using-tool");
      this.#panel.querySelector("#tool-instruction").textContent = this.#visit.route.guide;
      return;
    }
    const start = performance.now();
    const tick = (now) => {
      if (this.#gesture !== gesture) return;
      const progress = Math.min((now - start) / WARM_MS, 1);
      button.style.setProperty("--held", `${progress * 360}deg`);
      gesture.ready = progress >= WARM_WINDOW[0] && progress <= WARM_WINDOW[1];
      button.classList.toggle("warm-ready", gesture.ready);
      if (progress < 1) gesture.frame = requestAnimationFrame(tick);
    };
    gesture.frame = requestAnimationFrame(tick);
  }

  #moveGesture(event) {
    const gesture = this.#gesture;
    if (!gesture || event.pointerId !== gesture.id) return;
    const { input } = this.#visit.service;
    if (input !== "route" && input !== "stroke") return;
    const { x, y } = this.#pointerPosition(event);
    if (gesture.tool) {
      gesture.ready = gesture.tool.move({ x, y });
      this.#paintRoute(gesture.tool.next);
      this.#scene.classList.toggle("tool-ready", gesture.ready);
    } else {
      const { end } = this.#visit.stroke;
      gesture.ready = Math.abs(x - end.x) < 6 && Math.abs(y - end.y) < 7;
      this.#scene.classList.toggle("brush-ready", gesture.ready);
    }
    gesture.button.style.setProperty("--x", `${Math.max(0, Math.min(100, x))}%`);
    gesture.button.style.setProperty("--y", `${Math.max(0, Math.min(100, y))}%`);
  }

  #pointerPosition(event) {
    const bounds = this.#portrait.getBoundingClientRect();
    return {
      x: (event.clientX - bounds.left) / bounds.width * 100,
      y: (event.clientY - bounds.top) / bounds.height * 100,
    };
  }

  #paintRoute(next) {
    const currentPoint = this.#visit.route.circle && next === this.#visit.route.targets.length - 1 ? 0 : next;
    for (const node of this.#scene.querySelectorAll("[data-tool-target]")) {
      const index = Number(node.dataset.toolTarget);
      node.classList.toggle("tool-next", index === currentPoint);
      node.classList.toggle("tool-done", index < next && index !== currentPoint);
    }
    for (const node of this.#scene.querySelectorAll(`[data-treatment-step="${this.#visit.progress}"]`)) {
      node.classList.toggle("treated", Number(node.dataset.treatmentPoint) < next);
    }
  }

  #releaseGesture(event) {
    if (event.pointerId !== this.#gesture?.id) return;
    const { input } = this.#visit.service;
    if (input === "route") this.#moveGesture(event);
    if (this.#gesture.ready) this.#finishAction(this.#gesture.button);
    else {
      this.#stopGesture();
      if (input === "warm") this.#panel.querySelector("#care-instruction").textContent = "원이 초록색일 때 손을 떼면 수건을 올릴 수 있어요. 다시 시도해 보세요.";
      if (input === "route") this.#panel.querySelector("#tool-instruction").textContent = "도구를 놓치면 시작 위치로 돌아가요. 밝은 점을 순서대로 지나 마지막 지점에서 놓아 보세요.";
    }
  }

  #stopGesture() {
    const gesture = this.#gesture;
    if (!gesture) return;
    this.#gesture = null;
    cancelAnimationFrame(gesture.frame);
    if (gesture.button.hasPointerCapture(gesture.id)) gesture.button.releasePointerCapture(gesture.id);
    gesture.button.style.setProperty("--held", "0deg");
    gesture.button.classList.remove("warm-ready");
    const { input } = this.#visit.service;
    if (input === "route" || input === "stroke") {
      const { start } = input === "route" ? this.#visit.route : this.#visit.stroke;
      gesture.button.style.setProperty("--x", `${start.x}%`);
      gesture.button.style.setProperty("--y", `${start.y}%`);
    }
    if (input === "route") this.#paintRoute(0);
    this.#scene.classList.remove("brushing", "brush-ready", "using-tool", "tool-ready");
  }

  #actionClick(event) {
    const button = event.target.closest("[data-action-index]");
    if (button && !this.#gesture && (event.detail === 0 || this.#visit.service.input === "tap")) this.#finishAction(button);
  }

  #finishAction(button) {
    const x = button.style.getPropertyValue("--x");
    const y = button.style.getPropertyValue("--y");
    const count = this.#visit.progress;
    this.#stopGesture();
    this.#visit.complete(Number(button.dataset.actionIndex));
    if (this.#visit.progress === count) return;
    this.#render();
    const feedback = document.createElement("span");
    feedback.className = "care-ripple";
    feedback.style.setProperty("--x", x);
    feedback.style.setProperty("--y", y);
    feedback.setAttribute("aria-hidden", "true");
    feedback.addEventListener("animationend", () => feedback.remove(), { once: true });
    this.#scene.append(feedback);
    const item = services[this.#visit.current];
    this.#status.textContent = this.#visit.finished
      ? `${item.title} 완료.`
      : `${item.title} ${this.#visit.progress} / ${item.count}`;
    const next = this.#visit.finished
      ? this.#panel.querySelector("[data-action=continue]")
      : this.#scene.querySelector("[data-action-index]");
    next?.focus({ preventScroll: true });
    if (this.#visit.finished && window.matchMedia("(max-width: 720px)").matches) {
      this.#panel.scrollIntoView({ block: "nearest" });
    }
  }

  #animatePayment(previous, amount) {
    this.#wallet.textContent = `${previous} 코인`;
    let credited = false;
    this.#coins.play(coinSheet, (frame) => {
      if (frame < 37 || credited) return;
      credited = true;
      this.#wallet.textContent = `${this.#salon.balance} 코인`;
      this.#status.textContent = `${amount} 코인을 받았습니다.`;
    });
  }
}

new SalonScreen();
