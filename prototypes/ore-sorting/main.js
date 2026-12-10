"use strict";

(() => {
  const { OreSortingRun, RULES, MINERALS } = OreSorting;
  const { ConveyorTimeline: BatchTimeline, TIMING } = ConveyorTimeline;
  const audio = new SortingAudio(() => globalThis.AudioContext ? new AudioContext() : null);
  const ASSETS = "assets/pixel/";
  const app = document.getElementById("app");
  const market = document.getElementById("market-dialog");
  const announcement = document.getElementById("announcement");
  const seedLabel = document.getElementById("seed-label");
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const querySeed = new URLSearchParams(location.search).get("seed");
  const formatter = new Intl.NumberFormat("ko-KR");
  const money = value => formatter.format(value) + "원";
  const newSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];
  const firstSeed = querySeed && /^\d{1,10}$/.test(querySeed) ? Number(querySeed) >>> 0 : newSeed();
  let run = new OreSortingRun(firstSeed);
  let atHome = true;
  let skipRequested = false;
  let augmentConfirming = false;
  let augmentExchange = false;
  let stockExchange = false;
  let marketExit;

  const read = id => document.getElementById(id);
  function rawGem(mineral) {
    const piece = mineral === "rough" ? "ore-0" : mineral;
    const art = mineral === "common" ? "" : `<img src="${ASSETS}${piece}.png" alt="">`;
    return `<span class="gem gem--${mineral}" aria-hidden="true">${art}</span>`;
  }
  const key = label => `<kbd>${label}</kbd>`;
  const coin = `<img class="coin" src="${ASSETS}coin.png" alt="">`;
  const rerollIcon = '<span class="reroll-icon" aria-hidden="true">↻</span>';
  function coinValue(value, id = "", sign = "") {
    return `<span class="coins">${coin}<span${id ? ' id="' + id + '"' : ""}>${sign}${formatter.format(value)}</span><span class="sr-only">원</span></span>`;
  }

  const toolIcon = (id, className = "") => `<img class="${className}" src="${ASSETS}${id}.png" alt="">`;
  const marketAvailable = phase => phase === "ready";
  const selectingAugment = phase => ["opening", "buildup", "reward", "late"].includes(phase);

  function homeView() {
    return `<section class="home">
      <div class="home-copy"><h1>광석<br>선별소</h1>
        <p>광물을 팔아 목표 금액을 모으세요.</p>
        <button type="button" class="action" data-action="home-start">새 판 시작 ${key("Space")}</button>
      </div>
      <figure class="home-art"><img src="assets/home.png" alt="낮빛이 드는 광석 선별 작업장">
        <div class="home-minerals" aria-hidden="true">${MINERALS.map(mineral => rawGem(mineral.id)).join("")}</div>
      </figure>
    </section>`;
  }

  function augmentCard(state, aug, i) {
    const reward = state.phase === "reward";
    return `<article class="augment-choice">
          <button type="button" class="augment-option augment-option--${aug.mineral ?? "common"} ${aug.rare ? "rare" : ""}" data-action="augment" data-id="${aug.id}">
            <span class="augment-page">
              <span class="augment-figure">${toolIcon(aug.art)}${key(i + 1)}</span>
              <span class="augment-info">
                ${reward ? `<span class="augment-kind">${aug.rare ? "희귀 · " : ""}${{ link: "연계", steady: "안정", pivot: "전환" }[aug.kind]} 증강</span>` : ""}
                <span class="augment-title">${aug.name}</span>
                <span class="augment-effect">${aug.effect}</span>
                ${aug.upgrade ? `<span class="augment-upgrade">${aug.upgrade}</span>` : ""}
                ${state.phase === "opening" ? `<span class="starter-bin effect-row">${toolIcon(aug.mineral + "-bin")} 전용 통 포함</span>` : ""}
              </span>
            </span>
          </button>
          <button type="button" class="action secondary reroll-button augment-reroll" data-action="augment-reroll" data-id="${i}" ${aug.canReroll ? "" : "disabled"}>
            ${rerollIcon}교체<span class="sr-only"> · ${i + 1}번 증강</span>
          </button>
        </article>`;
  }

  function augmentView(state) {
    const reward = state.phase === "reward";
    return `<section class="opening augment-file${reward ? " round-reward" : ""}">
      <div class="opening-intro">
        ${reward ? `<p class="round-result">ROUND ${state.round} 승리 · 목표 금액 ${coinValue(state.checkpoint.goal)} 달성</p>` : ""}
        <h1>${reward ? "라운드 증강 선택" : state.phase === "opening" ? "첫 증강 선택" : "증강 선택"}</h1>
      </div>
      <div class="augment-options">
        ${state.picks.map((aug, i) => augmentCard(state, aug, i)).join("")}
      </div>
    </section>`;
  }

  function summaryView(state) {
    const progress = Math.min(100, state.cash / state.goal * 100);
    return `<section class="overview" aria-label="진행 상태">
      <div><p class="small-label">ROUND ${state.round}</p><h1>${state.turn}턴 <span>/ ${RULES.lastTurn}</span></h1></div>
      <div class="finances">
        <div><span class="money-label">잔액</span><strong>${coinValue(state.cash, "wallet")}</strong></div>
        <div><span class="money-label">목표 금액 · ${state.deadline}턴</span><strong>${coinValue(state.goal)}</strong><div class="progress"><i id="goal-progress" style="width:${progress}%"></i></div></div>
      </div>
    </section>`;
  }

  function binView(mineral) {
    const art = mineral.id === "common" ? rawGem("common") : toolIcon(mineral.id + "-bin", "bin-equipment");
    return `<article class="bin" id="bin-${mineral.id}" style="--gem-tint:${mineral.color}">
      <div class="bin-spark" aria-hidden="true"></div>
      <div class="bin-head">${art}<h3>${mineral.name}</h3></div>
      <div class="bin-data"><b id="count-${mineral.id}">0</b>${coinValue(0, "money-" + mineral.id)}</div>
    </article>`;
  }

  function trafficView(state) {
    const installed = MINERALS.filter(mineral => state.owned.some(item => item.id === mineral.id + "-bin"));
    const modules = state.owned.filter(item => item.type !== "전용 통");
    const augments = [state.augment, state.buildup, state.reward, state.late].filter(Boolean);
    return `<section class="station">
      <div class="station-header"><h2>선별 라인</h2>
        <div class="revenue-box"><span class="money-label">이번 매출</span><strong>${coinValue(0, "batch-revenue")}</strong></div>
      </div>
      <div class="combo-lane"><span id="press-combo" class="press-combo" role="img" hidden></span></div>
      <div id="machine" class="machine" data-belt-phase="loading">
        <img class="stage-hopper" src="assets/pixel/hopper.png" alt="">
        <img class="stage-crusher" src="assets/pixel/crusher.png" alt="">
        <div id="rail" class="rail" aria-hidden="true"></div>
        <div class="press-chamber" aria-hidden="true">
          <span class="piston-rod"></span>
          <img class="stage-piston" src="assets/pixel/piston.png" alt="">
        </div>
        <div id="ore-train" class="ore-train" aria-hidden="true"></div>
        <div id="fracture" class="fracture" aria-hidden="true" hidden><img alt="" class="shard-left"><img alt="" class="shard-right"><span class="revealed"></span></div>
        <div id="press-feedback" class="press-feedback"></div>
        <span id="return-signal" class="return-signal" hidden></span>
        <div class="machine-caption">${rawGem("rough")}<span id="ore-mode">투입</span><strong id="ore-count">0 / ${RULES.oreCount}</strong></div>
      </div>
      <div class="bins" aria-label="광물 분류통">
        ${installed.map(mineral => binView(mineral)).join("")}
        ${binView({ id: "common", name: "공용 배출구", color: "#6d8178" })}
      </div>
      ${modules.length ? `<div class="line-modules" aria-label="가동 설비">${modules.map(item =>
        `<div class="line-module" id="active-${item.id}" title="${item.name}">${toolIcon(item.art ?? item.id)}<span class="sr-only">${item.name}</span></div>`
      ).join("")}</div>` : ""}
      <div class="line-augments" aria-label="활성 증강">${augments.map(item =>
        `<span data-mineral="${item.mineral ?? ""}" class="${item.rare ? "rare" : ""}" title="${item.effect}">${item.name}</span>`
      ).join("")}</div>
      <div class="controls"><button type="button" class="action secondary" data-action="shop" aria-haspopup="dialog" ${marketAvailable(state.phase) ? "" : "disabled"}>설비 상점 ${key("S")}</button>${controlView(state)}</div>
    </section>`;
  }

  function controlView(state) {
    if (state.phase === "sorting") {
      return `<button type="button" class="action secondary" data-action="skip">연출 건너뛰기 ${key("Space")}</button>`;
    }
    return `<button type="button" class="action" data-action="start">가동 ${key("Space")}</button>`;
  }

  function shopEffect(item, augment) {
    if (item.type === "공급") return `${rawGem(item.mineral)} 비중 2 → 4`;
    if (item.type === "전용 통") return `${coin} 5 → 7 → 9…`;
    if (item.id === "scrap-value") return `${rawGem("common")} ${coin} 3 → 5`;
    if (item.id === "twin-crusher") return `${rawGem("amethyst")} 2 → +1${augment === "amethyst" ? "<small>증강 매 턴</small>" : ""}`;
    if (item.id !== "recovery") return item.effect;
    const interval = augment === "malachite" ? 2 : 3;
    return `${rawGem("common")} ${interval} → ${rawGem("malachite")} +1${augment === "malachite" ? "<small>증강 매 턴</small>" : ""}`;
  }

  function shopView(state, reveal) {
    return `<section class="shop">
      <div class="shop-heading"><h2 id="market-title" class="shop-sign">설비 상점</h2>
        <strong class="market-wallet" aria-label="잔액">${coinValue(state.cash, "market-cash")}</strong>
        <button type="button" class="action secondary" data-action="close-shop" autofocus>선별 라인 ${key("Esc")}</button></div>
      <div class="shop-options${reveal ? " reveal-stock" : ""}">
        ${state.offers.map((item, index) => {
          const installed = item.sold;
          const shortfall = installed ? 0 : Math.max(0, item.cost - state.cash);
          const disabled = installed || shortfall > 0;
          const price = installed ? `<span class="installed-check">✓ 구매 완료</span>` : coinValue(item.cost);
          const status = installed ? '<span class="sold-stamp" aria-hidden="true">SOLD OUT</span>'
            : shortfall ? `<span class="shop-shortfall">${coinValue(shortfall)} 부족</span>` : "";
          return `<button type="button" class="shop-card ${installed ? "purchased" : ""}" style="--slot:${index}"
              data-action="buy" data-id="${item.id}" title="${item.effect}" ${disabled ? "disabled" : ""}>
            <span class="shop-card-top">${price}${key(index + 1)}</span>
            <span class="equipment-plate">${toolIcon(item.art ?? item.id)}${status}</span>
            <span class="shop-card-title">${item.name}</span>
            <span class="shop-card-effect effect-row">${shopEffect(item, state.augment.id)}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="shop-footer">
        <button type="button" class="action reroll-button" data-action="shop-reroll" ${state.canRerollShop ? "" : "disabled"}>${rerollIcon}상품 리롤 ${coinValue(state.shopRerollCost)}</button>
      </div>
    </section>`;
  }

  function historyView(state) {
    if (!state.history.length) return "";
    return `<details class="history">
      <summary>가동 기록 <span>${state.history.length}턴</span></summary>
      <div class="log-wrap"><table><thead><tr><th>턴</th><th>구매한 설비</th><th>증강</th><th>최대 묶음</th><th>매출</th></tr></thead>
      <tbody>${[...state.history].reverse().map(batch =>
        `<tr><td>${batch.turn}</td><td>${batch.purchases.map(item => item.name).join(", ") || "—"}</td><td>${batch.activations}회${batch.recycled ? ` · 재투입 ${formatter.format(batch.recycled)}` : ""}</td><td>${batch.largestBatch}개</td><td>${money(batch.revenue)}</td></tr>`
      ).join("")}</tbody></table></div>
    </details>`;
  }

  function endingView(state) {
    const success = state.phase === "complete";
    return `<section class="ending">
      <div class="ending-icon" aria-hidden="true">${rawGem(success ? state.augment.mineral : "rough")}</div>
      <p class="small-label">${state.augment.name} · ${state.turn}턴</p>
      <h1>${success ? "ROUND " + state.round + " 승리" : "목표 미달"}</h1>
      <p>${success ? "목표 금액 " + money(state.checkpoint.goal) + "을 제출했어요. 남은 돈은 " + money(state.cash) + "입니다."
        : "목표 금액 " + money(state.checkpoint.goal) + "에 " + money(state.checkpoint.missing) + "이 부족했어요."}</p>
      <div class="closing-actions">
        <button type="button" class="action" data-action="retry">같은 시드 다시 ${key("Enter")}</button>
        <button type="button" class="action secondary" data-action="new-seed">새 시드</button>
      </div>
    </section>${historyView(state)}`;
  }

  function render(focus = false, revealStock = false) {
    const state = run.snapshot();
    if (market.open && !marketAvailable(state.phase)) market.close();
    seedLabel.textContent = atHome ? "" : "시드 " + state.seed;
    const openLog = !!app.querySelector(".history[open]");
    app.dataset.phase = atHome ? "home" : state.phase;
    app.dataset.turn = state.turn;
    if (atHome) {
      app.innerHTML = homeView();
    } else if (selectingAugment(state.phase)) {
      app.innerHTML = (state.phase === "opening" ? "" : summaryView(state)) + augmentView(state);
      dealAugmentSheets(app.querySelector(".augment-file"), state.phase === "reward");
    } else if (state.phase === "complete" || state.phase === "failed") {
      app.innerHTML = endingView(state);
    } else {
      app.innerHTML = summaryView(state) + trafficView(state) + historyView(state);
    }
    if (openLog && app.querySelector(".history")) app.querySelector(".history").open = true;
    if (market.open) refreshMarket(state, revealStock);
    else if (focus) app.querySelector("[data-action=start], [data-action=retry], [data-action=augment]")?.focus({ preventScroll: true });
  }

  function dealAugmentSheets(file, roundReward) {
    if (motionPreference.matches) return;
    file.classList.add("is-dealing");
    const viewport = window.visualViewport;
    const bottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
    const cards = [...file.querySelectorAll(".augment-option")].reverse();
    const pendingSounds = new Map();
    const animations = cards.map((card, index) => {
      const sheet = card.querySelector(".augment-page");
      const paper = sheet.getBoundingClientRect();
      pendingSounds.set(sheet, index);
      const rise = Math.max(28, bottom - paper.top + 28);
      const direction = index === 0 ? -1 : 1;
      const bend = Math.min(rise * .18, paper.width * (index === 1 ? .09 : .17));
      // Sample a circle whose chord runs from just below the screen to this slot.
      const radius = rise ** 2 / (8 * bend) + bend / 2;
      const centerX = radius - bend;
      const segments = 16;
      const frames = Array.from({ length: segments + 1 }, (_, step) => {
        if (step === segments) return { transform: "none" };
        const progress = step / segments;
        const y = rise * (1 - progress);
        const x = direction * (Math.sqrt(radius ** 2 - (y - rise / 2) ** 2) - centerX);
        const tilt = direction * 6 * Math.sin(Math.PI * progress);
        return { transform: `translate(${x}px,${y}px) rotate(${tilt}deg)` };
      });
      const animation = card.animate(frames, {
        duration: Math.min(630, 455 + rise * .18),
        delay: (roundReward ? 440 : 0) + [0, 78, 148][index],
        easing: "cubic-bezier(.22,.54,.39,1)",
        fill: "backwards",
      });
      animation.id = "augment-deal";
      return animation.finished;
    });
    function playVisibleSheets() {
      if (!file.isConnected || !file.classList.contains("is-dealing")) return;
      const visibleBottom = viewport ? viewport.offsetTop + viewport.height : innerHeight;
      for (const [sheet, index] of pendingSounds) {
        if (!sheet.isConnected) pendingSounds.delete(sheet);
        else if (sheet.getBoundingClientRect().top < visibleBottom) {
          pendingSounds.delete(sheet);
          if (!document.hidden) audio.paperSlide(index);
        }
      }
      if (pendingSounds.size) requestAnimationFrame(playVisibleSheets);
    }
    requestAnimationFrame(playVisibleSheets);
    void Promise.allSettled(animations).then(() => file.classList.remove("is-dealing"));
  }

  function refreshMarket(state, reveal = false) {
    const current = document.activeElement;
    const scroll = market.querySelector(".shop")?.scrollTop ?? 0;
    market.innerHTML = shopView(state, reveal);
    market.querySelector(".shop").scrollTop = scroll;
    if (market.open && current?.dataset.action) {
      const next = [...market.querySelectorAll("button:not(:disabled)")].find(button =>
        button.dataset.action === current.dataset.action && button.dataset.id === current.dataset.id);
      (next ?? market.querySelector("[data-action=close-shop]")).focus({ preventScroll: true });
    }
  }

  function closeMarket() {
    if (!market.open || marketExit) return;
    if (motionPreference.matches) {
      market.close();
      return;
    }
    const { transform, translate } = getComputedStyle(market);
    market.classList.add("leaving");
    marketExit = market.animate([
      { transform, translate },
      { transform: "none", translate: "0 -105dvh" },
    ], { duration: 300, easing: "cubic-bezier(.52,.07,.86,.59)", fill: "forwards" });
    marketExit.onfinish = () => {
      market.close();
      resetMarketExit();
    };
  }

  function resetMarketExit() {
    marketExit?.cancel();
    marketExit = null;
    market.classList.remove("leaving");
  }

  function showRound(state, won = false) {
    const banner = read("turn-banner");
    banner.innerHTML = `<div class="turn-title ${won ? "round-win" : ""}"><strong>ROUND ${state.round} ${won ? "승리" : "START"}</strong>
      ${won ? `<span>목표 금액 ${coinValue(state.checkpoint.goal)} ${state.phase === "complete" ? "제출" : "달성"}</span>` : ""}</div>`;
    const title = banner.firstElementChild;
    const frames = motionPreference.matches
      ? [{ opacity: 0 }, { opacity: 1, offset: .24 }, { opacity: 1, offset: .74 }, { opacity: 0 }]
      : [
        { transform: "translateX(-70vw)", opacity: .5, easing: "cubic-bezier(.18,.8,.22,1.1)" },
        { transform: "translateX(0)", opacity: 1, offset: .39 },
        { transform: "translateX(0)", opacity: 1, offset: .79 },
        { transform: "translateX(10vw)", opacity: 0 },
      ];
    title.animate(frames, { duration: won ? 1150 : 930 }).onfinish = () => title.remove();
  }

  function playPixelFx(parent, id, className, duration, { delay = 0, finished } = {}) {
    const sprite = document.createElement("span");
    sprite.className = "pixel-fx " + className;
    sprite.setAttribute("aria-hidden", "true");
    sprite.style.backgroundImage = `url("assets/fx/${id}.png")`;
    sprite.style.backgroundSize = (PIXELFX_FRAMES * 100) + "% 100%";
    parent.append(sprite);
    sprite.animate([{ backgroundPositionX: "0%" }, { backgroundPositionX: "100%" }], {
      duration, delay, easing: `steps(${PIXELFX_FRAMES - 1})`,
    }).onfinish = () => {
      sprite.remove();
      finished?.();
    };
    return sprite;
  }

  function highlightCard(event) {
    if (event.pointerType !== "mouse" || motionPreference.matches || augmentConfirming) return;
    const card = event.target.closest(".augment-option, .shop-card:not(:disabled)");
    if (!card || card.contains(event.relatedTarget)) return;
    const plate = card.querySelector(".augment-figure, .equipment-plate");
    if (!plate.querySelector(".card-glint")) playPixelFx(plate, "card-glint", "card-glint", 285);
  }

  function confirmCard(container, id, label, finished) {
    const card = [...container.querySelectorAll(".augment-option, .shop-card")].find(option => option.dataset.id === id);
    if (!card) {
      finished?.();
      return;
    }
    card.classList.add("is-confirmed");
    function showStamp() {
      const plate = card.querySelector(".augment-figure, .equipment-plate");
      plate.querySelector(".card-glint")?.remove();
      if (label) {
        const stamp = document.createElement("span");
        stamp.className = "card-stamp";
        stamp.textContent = label;
        stamp.setAttribute("aria-hidden", "true");
        plate.append(stamp);
        if (motionPreference.matches && !document.hidden) audio.approvalStamp();
      } else if (!document.hidden) {
        const impact = plate.querySelector(".sold-stamp")?.getAnimations()
          .find(animation => animation.animationName === "approval-rebound");
        audio.shopPurchase((impact?.effect.getTiming().delay ?? 0) / 1000);
      }
      if (motionPreference.matches) finished?.();
      else playPixelFx(plate, "card-select", "card-select", 295, { finished });
    }
    const entrance = card.getAnimations().find(animation => animation.id === "augment-deal");
    if (entrance) void entrance.finished.then(showStamp, showStamp);
    else showStamp();
  }

  function updateRevenue(revenue, amount, coinCount = 0) {
    if (amount <= Number(revenue.dataset.amount ?? 0)) return;
    revenue.dataset.amount = amount;
    revenue.textContent = formatter.format(amount);
    if (coinCount && !document.hidden) audio.collectCoins(coinCount);
    if (coinCount && !motionPreference.matches) {
      const total = revenue.parentElement;
      total.getAnimations().forEach(animation => animation.cancel());
      total.animate([
        { transform: "scale(1.46)" },
        { transform: "scale(.96)", offset: .68 },
        { transform: "scale(1)" },
      ], { duration: 220, easing: "ease-out" });
    }
  }

  function rewardCoinCount(price) {
    if (price >= 100) return 30;
    if (price >= 10) return Math.min(15, 9 + Math.floor(price / 10));
    return price >= 5 ? 5 : 4;
  }

  function flyRevenue(revenue, event) {
    const station = revenue.closest(".station");
    const origin = read("press-feedback").getBoundingClientRect();
    const target = revenue.parentElement.querySelector(".coin").getBoundingClientRect();
    const bounds = station.getBoundingClientRect();
    const press = station.querySelector(".stage-crusher").getBoundingClientRect();
    const combo = read("press-combo").getBoundingClientRect();
    const startX = origin.left - 32;
    const startY = origin.top - 12;
    const dx = target.left + target.width / 2 - startX;
    const dy = target.top + target.height / 2 - startY;
    const rightOfPress = Math.min(bounds.right - 8, Math.max(press.right, combo.right) + 19) - startX;
    const atPressTop = press.top + 6 - startY;
    const flight = document.createElement("span");
    flight.className = "revenue-flight";
    flight.style.left = (startX - bounds.left) + "px";
    flight.style.top = (startY - bounds.top) + "px";
    station.append(flight);
    const count = rewardCoinCount(event.price);
    const duration = 350;
    for (let i = 0; i < count; i++) {
      const order = i / (count - 1);
      const spread = (order - .5) * (38 + Math.min(42, count * 2));
      const rise = 10 + (i % 5) * 5;
      const delay = Math.round(order * Math.min(108, count * 20));
      const coin = playPixelFx(flight, "coin-flight", "revenue-coin", duration, {
        delay,
        finished: () => {
          if (i === 0 && revenue.isConnected) updateRevenue(revenue, event.totalRevenue, count);
          if (i === count - 1) flight.remove();
        },
      });
      coin.animate([
        { opacity: 0, transform: "scale(.52)", offset: 0 },
        { opacity: 1, transform: `translate(${spread}px, ${-rise}px) scale(1.08)`, offset: .26 },
        { opacity: 1, transform: `translate(${rightOfPress + spread * .1}px, ${atPressTop + rise * .15}px)`, offset: .6 },
        { opacity: 1, transform: `translate(${rightOfPress}px, ${dy + 10}px) scale(.8)`, offset: .84 },
        { opacity: .86, transform: `translate(${dx}px, ${dy}px) scale(.54)`, offset: 1 },
      ], { duration, delay, fill: "both", easing: "ease-in" });
    }
  }

  function showCombo(streak, reduced, hold = false) {
    if (streak < 2) return;
    const badge = read("press-combo");
    badge.getAnimations().forEach(animation => animation.cancel());
    badge.hidden = false;
    badge.setAttribute("aria-label", "콤보 " + streak);
    const animated = !hold && !reduced && streak <= 16;
    badge.textContent = animated ? "" : "×" + streak + " COMBO";
    badge.style.backgroundImage = animated ? `url("assets/fx/combo-${streak}.png")` : "";
    badge.style.backgroundSize = animated ? (PIXELFX_FRAMES * 100) + "% 100%" : "";
    const stableFrame = 9;
    const held = (stableFrame / (PIXELFX_FRAMES - 1) * 100) + "%";
    badge.style.backgroundPositionX = animated ? held : "";
    if (hold) return;
    const frames = animated ? [
      { opacity: 1, backgroundPositionX: "0%", easing: `steps(${stableFrame})` },
      { opacity: 1, backgroundPositionX: held, offset: .18 },
      { opacity: 1, backgroundPositionX: held, offset: .88 },
      { opacity: 0, backgroundPositionX: held },
    ] : [{ opacity: 1 }, { opacity: 1, offset: .88 }, { opacity: 0 }];
    const duration = (TIMING.comboTail - 8) / TIMING.fps * 1000 / (reduced ? 1.8 : 1);
    badge.animate(frames, { duration }).onfinish = () => {
      if (badge.getAnimations().length === 0) badge.hidden = true;
    };
  }

  function showLanding(bin, event, streak) {
    const reduced = motionPreference.matches;
    const boost = Math.max(0, SortingAudio.comboLevel(streak) - 1);
    const feedback = read("press-feedback");
    const spark = bin.querySelector(".bin-spark");
    spark.getAnimations().forEach(animation => animation.cancel());
    feedback.querySelector(".coin-pop-fx")?.remove();

    if (!reduced) {
      playPixelFx(feedback, "coin-pop", "coin-pop-fx", 295);
      spark.animate([
        { transform: "scale(.58)", opacity: Math.min(1, .67 + boost * .052) },
        { transform: `scale(${1.04 + boost * .115})`, opacity: 0 },
      ], { duration: 290 + boost * 18, easing: "ease-out" });
    }

    feedback.querySelector(".landing-coins")?.remove();
    const payout = document.createElement("span");
    payout.className = "landing-coins";
    payout.setAttribute("aria-hidden", "true");
    payout.innerHTML = coinValue(event.price, "", "+");
    feedback.append(payout);
    const distance = 19 + boost * 2;
    const frames = reduced ? [{ opacity: 1 }, { opacity: 1, offset: .62 }, { opacity: 0 }] : [
      { transform: "translateY(6px) scale(.78)", opacity: .85 },
      { transform: `translateY(-${distance}px) scale(${1 + boost * .042})`, opacity: 1, offset: .28 },
      { transform: `translateY(-${distance + 10}px) scale(1)`, opacity: 1, offset: .68 },
      { transform: `translateY(-${distance + 17}px) scale(1)`, opacity: 0 },
    ];
    payout.animate(frames, { duration: reduced ? 400 : 520, easing: "ease-out" }).onfinish = () => payout.remove();
  }

  function showSale(event, streak, recent) {
    const revenue = read("batch-revenue");
    if (recent && !motionPreference.matches) flyRevenue(revenue, event);
    else updateRevenue(revenue, event.totalRevenue, recent ? rewardCoinCount(event.price) : 0);
    read("count-" + event.destination).textContent = event.count;
    read("money-" + event.destination).textContent = formatter.format(event.bucketRevenue);
    if (!recent) return;
    const bin = read("bin-" + event.destination);
    showLanding(bin, event, streak);
    const moduleId = event.source === "쌍결정 분쇄기" ? "twin-crusher" :
      event.source.includes("회수") ? "recovery" : event.destination === "common" ? "scrap-value" : "";
    const module = read("active-" + moduleId);
    if (module && !motionPreference.matches) {
      module.getAnimations().forEach(animation => animation.cancel());
      module.animate([{ backgroundColor: "#f4ca72" }, { backgroundColor: "#dce9d9" }], { duration: 280 });
    }
  }

  function flightFor(station, machine, event, launchTick) {
    const recovery = event.source.includes("회수");
    const source = recovery ? read("bin-common").getBoundingClientRect() : machine.getBoundingClientRect();
    const destination = read("bin-" + event.destination).getBoundingClientRect();
    const bounds = station.getBoundingClientRect();
    const x = source.left + source.width * (recovery ? .5 : TIMING.crusher) - bounds.left;
    const y = source.top + source.height * (recovery ? .25 : .66) - bounds.top;
    const dx = destination.left + destination.width * .5 - bounds.left - x;
    const dy = destination.top + destination.height * .22 - bounds.top - y;
    const gem = document.createElement("span");
    gem.className = "flying-gem";
    gem.setAttribute("aria-hidden", "true");
    gem.style.left = Math.round(x) + "px";
    gem.style.top = Math.round(y) + "px";
    gem.innerHTML = rawGem(event.mineral);
    station.append(gem);
    return { gem, dx, dy, launchTick };
  }

  function startSorting() {
    const events = run.startSorting();
    if (!events) return;
    const timeline = new BatchTimeline(events);
    if (!motionPreference.matches) {
      const combos = timeline.cues.filter(cue => cue.streak >= 2 && cue.streak <= 16).map(cue => "combo-" + cue.streak);
      for (const id of new Set(["press-break", "coin-pop", "coin-flight", ...combos])) {
        const image = new Image();
        image.src = "assets/fx/" + id + ".png";
        void image.decode().catch(() => {});
      }
    }
    audio.beginBatch();
    skipRequested = false;
    render();
    announcement.textContent = "투입구에서 원석 10개가 차례로 나옵니다.";
    const machine = read("machine");
    machine.style.setProperty("--infeed", (timeline.infeed * 100) + "%");
    const station = machine.closest(".station");
    const train = read("ore-train");
    const rail = read("rail");
    const fracture = read("fracture");
    const shards = fracture.querySelectorAll("img");
    const reveal = fracture.querySelector(".revealed");
    const oreCount = read("ore-count");
    const oreMode = read("ore-mode");
    const returnSignal = read("return-signal");
    const flights = new Map();
    const reduced = motionPreference.matches;
    const { seed, turn } = run.snapshot();
    const rockArt = index => ASSETS + "ore-" + ((seed + (index - 1) * 3 + turn) % 5) + ".png";
    function createRock(returning = false) {
      const rock = document.createElement("img");
      rock.className = returning ? "train-rock returned-rock" : "train-rock";
      rock.alt = "";
      rock.hidden = true;
      train.append(rock);
      return rock;
    }
    const rocks = Array.from({ length: timeline.rockCount }, (_, index) => {
      const rock = createRock();
      rock.dataset.ore = index + 1;
      rock.src = rockArt(index + 1);
      return rock;
    });
    const returnedRocks = [];
    let width = machine.clientWidth;
    const resize = new ResizeObserver(() => { width = machine.clientWidth; });
    resize.observe(machine);
    let started;
    let cueIndex = 0;
    let previousTick = -1;
    let previousPhase = "";
    let cracks = 0;
    let loaded = 0;
    let refeedStarted = false;
    let lastStatus = "";
    let crackedAt = -Infinity;
    let finished = false;

    function finish() {
      if (finished) return;
      finished = true;
      resize.disconnect();
      const result = run.settle();
      run.advance();
      const state = run.snapshot();
      render(true);
      if (state.phase === "reward" || state.phase === "complete") showRound(state, true);
      announcement.textContent = "정산 완료. 매출 " + money(result.revenue) + "."
        + (result.capped ? " 자수정 연쇄 999콤보 정산." : "")
        + (state.phase === "ready" ? " " + state.turn + "턴 가동 준비." : "")
        + (state.phase === "buildup" || state.phase === "late" ? " 증강을 선택하세요." : "")
        + (state.phase === "reward" ? " 라운드 승리. 증강을 선택하세요." : "");
    }

    function placeRock(rock, state) {
      const lift = reduced ? 0 : -state.lift * 56;
      const tilt = reduced ? 0 : state.tilt;
      rock.style.transform = `translate(${Math.round(width * state.x)}px, ${lift}%) rotate(${tilt}deg)`;
      rock.style.opacity = reduced ? 1 : Math.min(1, .44 + state.reveal * .56);
      rock.style.scale = reduced ? 1 : .85 + state.reveal * .15;
    }

    function draw(now) {
      if (skipRequested) { finish(); return; }
      started ??= now;
      const visualTick = (now - started) * TIMING.fps / 1000 * (reduced ? 1.8 : 1);
      const tick = Math.min(timeline.endTick, Math.floor(timeline.playbackTick(visualTick)));
      if (tick === previousTick) { requestAnimationFrame(draw); return; }
      previousTick = tick;
      const frame = timeline.frame(tick);
      machine.dataset.speed = frame.fast ? "fast" : "normal";
      if (frame.phase !== previousPhase) {
        previousPhase = frame.phase;
        machine.dataset.beltPhase = frame.phase;
        if (frame.phase === "moving") {
          oreMode.textContent = "파쇄";
          oreCount.textContent = cracks + " / " + RULES.oreCount;
        }
      }
      const travelPx = Math.round(width * frame.travel);
      rail.style.backgroundPositionX = travelPx + "px";
      machine.style.setProperty("--piston-stroke", reduced ? 0 : frame.piston);
      machine.style.setProperty("--hopper-kick", reduced ? 0 : frame.kick);
      const loading = frame.phase === "loading" || frame.phase === "queued";
      let onBelt = 0;
      for (const [index, rock] of rocks.entries()) {
        const state = timeline.rockAt(index, tick, frame.travel);
        rock.hidden = !state.visible;
        if (state.visible) {
          onBelt++;
          placeRock(rock, state);
        }
      }
      const onReturnBelt = timeline.visibleReturns(tick);
      while (returnedRocks.length < onReturnBelt.length) returnedRocks.push(createRock(true));
      for (const [index, rock] of returnedRocks.entries()) {
        const state = onReturnBelt[index];
        rock.hidden = !state;
        if (!state) continue;
        if (rock.dataset.ore !== String(state.index)) {
          rock.dataset.ore = state.index;
          rock.src = rockArt(state.index);
        }
        placeRock(rock, state);
      }
      if (loading && onBelt !== loaded) {
        loaded = onBelt;
        oreCount.textContent = loaded + " / " + RULES.oreCount;
        if (!document.hidden) audio.feed(loaded);
      }
      const fastSales = new Map();
      let lastFastSale;
      let lastNormalCombo;
      while (timeline.cues[cueIndex]?.tick <= tick) {
        const cue = timeline.cues[cueIndex++];
        const age = tick - cue.tick;
        const audible = !frame.fast && !document.hidden && age < TIMING.saleGap;
        if (cue.kind === "crack") {
          cracks = cue.event.index;
          crackedAt = cue.tick;
          if (!frame.fast) {
            if (audible) audio.crack(cracks);
            if (!reduced && audible) playPixelFx(machine, "press-break", "press-break-fx", 255);
            for (const shard of shards) shard.src = rockArt(cracks);
            reveal.innerHTML = rawGem(cue.event.mineral);
          }
        } else if (cue.kind === "launch" && !reduced && !frame.fast) {
          flights.set(cue.launch, flightFor(station, machine, cue.event, cue.launch));
        } else if (cue.kind === "sale") {
          flights.get(cue.launch)?.gem.remove();
          flights.delete(cue.launch);
          refeedStarted ||= cue.event.returned > 0;
          if (frame.fast) {
            fastSales.set(cue.event.destination, cue);
            lastFastSale = cue;
          } else {
            const recent = !document.hidden && age < TIMING.saleGap * 3;
            showSale(cue.event, cue.streak, recent);
            if (recent && cue.streak >= 2) lastNormalCombo = cue;
            audio.land(cue.streak, audible);
          }
        }
      }
      machine.dataset.cracks = cracks;
      if (!loading) {
        oreMode.textContent = cracks > RULES.oreCount ? "재파쇄" : "파쇄";
        oreCount.textContent = cracks > RULES.oreCount
          ? formatter.format(cracks - RULES.oreCount) : cracks + " / " + RULES.oreCount;
      }
      const capped = lastFastSale?.streak === RULES.refeedLimit;
      for (const cue of fastSales.values()) {
        showSale(cue.event, cue.streak, capped && cue === lastFastSale && !document.hidden);
      }
      const combo = lastFastSale ?? lastNormalCombo;
      if (combo) showCombo(combo.streak, reduced, frame.fast);
      if (capped) {
        machine.dataset.capped = "true";
        announcement.textContent = "999콤보. 자수정 연쇄를 정산합니다.";
      }
      const status = machine.dataset.capped === "true" ? "정산 중"
        : refeedStarted ? (frame.fast ? "고속 재생" : "재투입") : "";
      if (lastStatus !== status) {
        lastStatus = status;
        returnSignal.hidden = !status;
        returnSignal.textContent = status;
      }
      const age = tick - crackedAt;
      fracture.hidden = age >= 13 || frame.fast;
      if (!fracture.hidden) {
        const shift = reduced ? 7 : Math.round(age * 1.5 + 4);
        shards[0].style.transform = "translateX(-" + shift + "px)";
        shards[1].style.transform = "translateX(" + shift + "px)";
      }
      for (const flight of flights.values()) {
        const time = Math.max(0, (tick - flight.launchTick) / TIMING.flightTicks);
        const arc = -38 * time * (1 - time);
        flight.gem.style.transform = `translate(${Math.round(flight.dx * time)}px, ${Math.round(flight.dy * time + arc)}px)`;
      }
      if (tick >= timeline.endTick) finish();
      else requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  function dispatch(action, id) {
    if (augmentConfirming || augmentExchange || marketExit) return;
    if (action === "home-start" && atHome) {
      atHome = false;
      audio.beginBatch();
      render(true);
    } else if (action === "augment" && !atHome) {
      const { phase, picks } = run.snapshot();
      if (!run.chooseAugment(id)) return;
      augmentConfirming = true;
      announcement.textContent = picks.find(pick => pick.id === id).name + " 선택 완료.";
      confirmCard(app, id, "승인", () => {
        setTimeout(() => {
          augmentConfirming = false;
          render(true);
          if (phase === "opening" || phase === "reward") showRound(run.snapshot());
        }, 650);
      });
    } else if (action === "augment-reroll") {
      rerollAugment(Number(id));
    } else if (action === "shop" && marketAvailable(run.snapshot().phase) && !market.open) {
      refreshMarket(run.snapshot(), true);
      audio.beginBatch();
      market.showModal();
    } else if (action === "close-shop" && market.open) {
      closeMarket();
    } else if (action === "shop-reroll" && market.open) {
      rerollMarket();
    } else if (action === "buy" && market.open && !stockExchange && run.buy(id)) {
      announcement.textContent = run.snapshot().bought.name + " 설치 완료.";
      render();
      confirmCard(market, id);
    } else if (action === "start" && !market.open) {
      void startSorting();
    } else if (action === "skip") {
      skipRequested = true;
    } else if (action === "retry" || action === "new-seed") {
      run = new OreSortingRun(action === "retry" ? run.snapshot().seed : newSeed());
      render(true);
    }
  }

  function sweepAway(card, distance, delay = 0) {
    const { transform, opacity } = getComputedStyle(card);
    card.getAnimations().forEach(animation => animation.cancel());
    return card.animate([
      { transform, opacity },
      { transform: `translateX(-${distance * .68}px) rotate(-4deg)`, opacity, offset: .68 },
      { transform: `translateX(-${distance}px) rotate(-7deg)`, opacity: 0 },
    ], { delay, duration: 180, easing: "cubic-bezier(.32,.17,.58,1)", fill: "both" }).finished;
  }

  function rerollAugment(index) {
    if (!run.rerollAugment(index)) return;
    const oldChoice = app.querySelectorAll(".augment-choice")[index];
    const card = oldChoice.querySelector(".augment-option");
    if (!document.hidden) audio.augmentReroll();
    function replace() {
      augmentExchange = false;
      if (!oldChoice.isConnected) return;
      const state = run.snapshot();
      oldChoice.outerHTML = augmentCard(state, state.picks[index], index);
      const choice = app.querySelectorAll(".augment-choice")[index];
      choice.classList.add("rerolled");
      app.querySelectorAll("[data-action=augment-reroll]").forEach((button, i) => {
        button.disabled = !state.picks[i].canReroll;
      });
      choice.querySelector("[data-action=augment]").focus({ preventScroll: true });
      announcement.textContent = (index + 1) + "번 증강을 교체했습니다.";
    }
    if (motionPreference.matches) replace();
    else {
      augmentExchange = true;
      void sweepAway(card, Math.max(125, card.offsetWidth * .80)).then(replace, replace);
    }
  }

  function rerollMarket() {
    if (stockExchange || !run.rerollShop()) return;
    const shelf = market.querySelector(".shop-options");
    const { cash, goal } = run.snapshot();
    read("wallet").textContent = formatter.format(cash);
    read("market-cash").textContent = formatter.format(cash);
    read("goal-progress").style.width = Math.min(100, cash / goal * 100) + "%";
    if (!document.hidden) audio.marketReroll();
    function replace() {
      stockExchange = false;
      if (!shelf.isConnected || !market.open || marketExit) return;
      render();
      market.querySelector(".shop-options").classList.add("restocked");
      announcement.textContent = "상점 상품을 교체했습니다.";
    }
    if (motionPreference.matches) replace();
    else {
      stockExchange = true;
      shelf.classList.add("discarding");
      const cards = [...shelf.querySelectorAll(".shop-card")].reverse();
      const distance = Math.max(100, Math.min(300, market.clientWidth * .28));
      void Promise.allSettled(cards.map((card, i) => sweepAway(card, distance, i * 19))).then(replace);
    }
  }

  function handleAction(event) {
    const button = event.target.closest("button[data-action]");
    if (button) dispatch(button.dataset.action, button.dataset.id);
  }
  app.addEventListener("click", handleAction);
  market.addEventListener("click", handleAction);
  app.addEventListener("pointerover", highlightCard);
  app.addEventListener("animationstart", event => {
    if (event.animationName === "approval-rebound" && !document.hidden) audio.approvalStamp();
  });
  market.addEventListener("pointerover", highlightCard);
  market.addEventListener("animationstart", event => {
    if (event.target === market && event.animationName === "shop-latch") audio.marketLatch();
  });
  market.addEventListener("cancel", event => {
    event.preventDefault();
    closeMarket();
  });
  market.addEventListener("close", () => {
    if (market.open) return;
    resetMarketExit();
    app.querySelector("[data-action=shop]:enabled")?.focus({ preventScroll: true });
  });

  document.addEventListener("keydown", event => {
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (atHome) {
      if (event.code === "Space") {
        event.preventDefault();
        dispatch("home-start");
      }
      return;
    }
    const state = run.snapshot();
    if (event.key.toLowerCase() === "s" && marketAvailable(state.phase)) {
      event.preventDefault();
      dispatch(market.open ? "close-shop" : "shop");
      return;
    }
    const index = ["1", "2", "3", "4", "5"].indexOf(event.key);
    if (index !== -1) {
      const selecting = selectingAugment(state.phase);
      const id = selecting ? state.picks[index]?.id : market.open ? state.offers[index]?.id : null;
      if (!id) return;
      event.preventDefault();
      dispatch(selecting ? "augment" : "buy", id);
    } else if (event.code === "Space" && !market.open && (state.phase === "ready" || state.phase === "sorting")) {
      event.preventDefault();
      dispatch(state.phase === "ready" ? "start" : "skip");
    }
  });

  render();
})();
