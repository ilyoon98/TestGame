"use strict";

(() => {
  const { OreSortingRun, RULES, MINERALS, PROCESSES } = OreSorting;
  const { ConveyorTimeline: BatchTimeline, TIMING } = ConveyorTimeline;
  const audio = new SortingAudio(() => globalThis.AudioContext ? new AudioContext() : null);
  const ASSETS = "assets/pixel/";
  const app = document.getElementById("app");
  const market = document.getElementById("market-dialog");
  const contract = document.getElementById("focus-dialog");
  const dual = document.getElementById("dual-dialog");
  const processing = document.getElementById("process-dialog");
  const receipt = document.getElementById("receipt-dialog");
  const submission = document.getElementById("submit-dialog");
  let shelfPage = 0;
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
  let swapChoice = null;
  const pendingInstallations = new Set();

  const read = id => document.getElementById(id);
  function rawGem(mineral) {
    const piece = mineral === "rough" ? "ore-0" : mineral;
    const art = mineral === "common" ? "" : `<img src="${ASSETS}${piece}.png" alt="">`;
    return `<span class="gem gem--${mineral}" aria-hidden="true">${art}</span>`;
  }
  const percent = chance => formatter.format(Math.round(chance * 1000) / 10) + "%";
  const key = label => `<kbd>${label}</kbd>`;
  const coin = `<img class="coin" src="${ASSETS}coin.png" alt="">`;
  const rerollIcon = '<span class="reroll-icon" aria-hidden="true">↻</span>';
  function coinValue(value, id = "", sign = "") {
    return `<span class="coins${value>=1000000?" large":""}${value>=1000000000?" huge":""}">${coin}<span${id ? ' id="' + id + '"' : ""}>${sign}${formatter.format(value)}</span><span class="sr-only">원</span></span>`;
  }

  function writeAmount(element, amount) {
    element.textContent = formatter.format(amount);
    element.parentElement.classList.toggle("large",amount>=1000000);
    element.parentElement.classList.toggle("huge",amount>=1000000000);
  }

  const toolIcon = (id, className = "") => `<img class="${className}" src="${ASSETS}${id}.png" alt="">`;
  const sourcesById = new Map([...OreSorting.EQUIPMENT, ...OreSorting.AUGMENTS, ...Object.values(PROCESSES)]
    .map(item => [item.id, item]));
  const activeGear = (state, item) => state.specialBins.includes(item.id) ? PROCESSES[item.id] : item;
  const visibleSteps = 4;
  const marketAvailable = phase => phase === "ready";
  const selectingAugment = phase => ["opening", "buildup", "reward"].includes(phase);

  function homeView() {
    return `<section class="home">
      <div class="home-copy">
        <div class="home-minerals" aria-hidden="true">${MINERALS.map(mineral => rawGem(mineral.id)).join("")}</div>
        <h1><span>광석</span><br>선별소</h1>
        <p>같은 광물 10개면 <b>잭팟 ×50!</b><br>4턴 안에 목표 매출을 올리고<br>잔액에서 목표액을 제출하세요.</p>
        <button type="button" class="action engage" data-action="home-start">새 판 시작 ${key("Space")}</button>
      </div>
      <figure class="home-art"><img src="assets/home.png" alt="낮빛이 드는 광석 선별 작업장">
        <span class="workshop-light" aria-hidden="true"></span>
      </figure>
    </section>`;
  }

  function crystalOdds(refeed) {
    if (refeed?.chance === 1) return "항상 100%";
    const guaranteed = refeed?.guaranteed ?? RULES.guaranteedRefeeds;
    return `턴당 ${guaranteed}개까지 100% → 이후 ${percent(refeed?.chance ?? RULES.refeedChance)}`;
  }

  function effectText(item, refeed) {
    if (item.mods?.refeed) return `${item.effect} ${crystalOdds(refeed)}`;
    if (item.requiresRefeed && !item.mods.perfect && refeed?.chance === 1) {
      return `${item.effect} (완전 결정화로 비활성)`;
    }
    return item.effect;
  }

  function linkTicket(state, candidate, retiredId) {
    const link = OreLinks.match(candidate, state, retiredId);
    if (!link) return "";
    const { partner, detail, warning } = link;
    const tag = warning ? "주의" : PROCESSES[candidate.id] ? "가공 시" : "연계";
    return `<span class="link-ticket${warning ? " caution" : ""}" title="${partner.name} · ${detail}">
      ${toolIcon(partner.art ?? partner.id)}<b>${tag}</b>
      <span>${partner.name}</span><strong>${detail}</strong>
    </span>`;
  }

  function augmentCard(state, aug, i) {
    return `<article class="augment-choice">
          <button type="button" class="augment-option augment-option--${aug.mineral ?? "common"} ${aug.tier}" data-action="augment" data-id="${aug.id}">
            <span class="augment-page">
              <span class="augment-figure">${toolIcon(aug.art)}${key(i + 1)}</span>
              <span class="augment-info">
                <span class="augment-kind"><span aria-hidden="true">${{normal:"◆",rare:"◆◆",legendary:"◆◆◆"}[aug.tier]}</span> ${OreSorting.tiers[aug.tier]}</span>
                <span class="augment-title">${aug.name}</span>
                <span class="augment-effect">${OreLinks.suspended(aug,state.specialBins) ? aug.effect : effectText(aug, state.refeed)}</span>
                ${linkTicket(state, aug)}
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
    const last = state.history.at(-1);
    return `<section class="opening augment-file${reward ? " round-reward" : ""}">
      <div class="opening-intro">
        ${last ? `<div class="round-notes">
          ${reward ? `<p class="round-result">STAGE ${state.round} 승리 · ${coinValue(state.checkpoint.goal)} 제출</p>` : ""}
          <button type="button" class="receipt-open" data-action="receipt" aria-haspopup="dialog">직전 매출 ${coinValue(last.revenue)} ${key("R")}</button>
        </div>` : ""}
        <h1>증강 선택</h1>
      </div>
      <div class="augment-options">
        ${state.picks.map((aug, i) => augmentCard(state, aug, i)).join("")}
      </div>
    </section>`;
  }

  function summaryView(state) {
    const upcoming = state.phase === "reward";
    const goal = upcoming ? OreSorting.stageGoal(state.round + 1) : state.goal;
    const sales = upcoming ? 0 : state.stageRevenue;
    const walletLabel = sales >= goal && state.cash < goal ? "잔액 부족" : "잔액";
    return `<section class="overview" aria-label="진행 상태">
      <div><p class="small-label">${state.round > RULES.finalRound ? "∞ " : ""}STAGE ${state.round}</p><h1>${state.roundTurn}턴 <span>/ ${RULES.roundLength}</span></h1></div>
      <div class="finances">
        <div class="cash-status" data-funded="${state.cash>=goal}" title="이월금은 잔액에 남습니다. 마감할 때 목표액만큼 남겨 두세요.">
          <span class="money-label" id="cash-label">${walletLabel}</span><strong>${coinValue(state.cash, "wallet")}</strong>
          <div class="progress"><i id="cash-progress" style="width:${Math.min(100,state.cash/goal*100)}%"></i></div>
        </div>
        <div class="stage-status" data-funded="${sales>=goal}" data-sales="${sales}" data-goal="${goal}" title="이번 스테이지의 매출만 집계합니다. 상점에서 지출해도 매출은 유지됩니다.">
          <span class="money-label">${upcoming ? "다음 목표" : "스테이지 매출"}</span>
          <strong><span id="stage-sales">${formatter.format(sales)}</span><span class="goal-slash"> / </span>${coinValue(goal)}</strong>
          <div class="progress"><i id="goal-progress" style="width:${Math.min(100,sales/goal*100)}%"></i></div>
        </div>
      </div>
      ${state.early ? `<button type="button" class="action submit-early" data-action="submit" aria-haspopup="dialog">
        지금 제출 ${key("E")}<small>${bonusText(state)}</small></button>` : ""}
    </section>`;
  }

  function bonusText(state) {
    return `${state.round === RULES.finalRound ? "무한 모드" : "다음"} 상점 후보 +${state.early.skipped}`;
  }

  function quotedItem(state, item) {
    const link = OreLinks.match(item,state);
    const tag = link?.warning ? "주의" : PROCESSES[item.id] ? "가공 시" : "연계";
    const note = link ? `${tag} · ${link.partner.name} · ${link.detail}` : item.effect;
    const short = item.cost - state.early.remaining;
    return `<li data-offer="${item.id}">
      ${toolIcon(item.id,"quoted-art")}
      <div><b>${item.name}</b><small class="${link ? link.warning ? "quote-warn" : "quote-link" : ""}">${note}</small></div>
      <div class="quote-price">${coinValue(item.cost)}${short > 0 ? `<small class="quote-warn">${money(short)} 부족</small>` : ""}</div>
    </li>`;
  }

  function showSubmission(state) {
    const quote = run.submissionPreview();
    if (!quote) return;
    hideDetail();
    submission.innerHTML = `<p class="small-label">STAGE ${state.round} · 조기 마감</p>
      <h2 id="submit-title">목표 금액 제출서</h2>
      <dl><dt>제출액</dt><dd>${coinValue(state.goal)}</dd>
        <dt>제출 후 잔액</dt><dd>${coinValue(state.early.remaining)}</dd>
        ${state.carry ? `<dt>공작석 이월</dt><dd>${rawGem("malachite")} ${state.carry} → ${quote.carry}개</dd>` : ""}
        ${state.reservation ? `<dt>예약 유지</dt><dd>${rawGem(state.reservation)} ${OreSorting.mineralById[state.reservation].name} 3개</dd>` : ""}
        ${state.focus ? `<dt>광맥 집중 종료</dt><dd>${rawGem(state.focus)} ${OreSorting.mineralById[state.focus].name}</dd>` : ""}
      </dl>
      <div class="trade-slip"><b>${state.early.skipped}턴 포기</b> → <b>${bonusText(state)}</b></div>
      <ul class="quoted-stock" aria-label="다음 상점 추가 상품과 예상 가격">
        ${quote.extras.map(item=>quotedItem(state,item)).join("")}
      </ul>
      <p class="quote-caption">첫 진열 한정 · 현재 설비 기준 예상가 · 별도 구매</p>
      <footer><button type="button" class="action secondary" autofocus>취소 ${key("Esc")}</button>
        <button type="button" class="seal">제출 확정</button></footer>`;
    submission.showModal();
    audio.paperSlide(0);
  }

  submission.addEventListener("cancel", event => {
    if (submission.classList.contains("sealed")) event.preventDefault();
  });
  submission.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button || submission.classList.contains("sealed")) return;
    if (!button.matches(".seal")) return submission.close();
    if (!run.submitEarly()) return submission.close();
    submission.classList.add("sealed");
    button.textContent = "제출 완료";
    audio.approvalStamp();
    setTimeout(() => {
      submission.close();
      submission.classList.remove("sealed");
      render(true);
      const state = run.snapshot();
      showRound(state, state.phase !== "ready");
      announcement.textContent = "조기 제출 완료.";
    }, 560);
  });

  function binLevel(count, threshold) {
    if (count >= threshold) return 4;
    if (count >= threshold - 2) return 3;
    if (count >= 3) return 2;
    return count ? 1 : 0;
  }

  function binView(state, mineral, index, last) {
    const {threshold} = state;
    const id = mineral.id;
    const binId = id + "-bin";
    const installed = state.owned.some(o => o.id === binId);
    const mode = state.specialBins.includes(binId) ? PROCESSES[binId] : null;
    const n = last?.count ?? 0;
    const level = binLevel(n, threshold);
    const premium = mineral.premium ? `${RULES.pyriteBonusRounds}스테이지까지 기본가 +${mineral.premium}원` : "";
    return `<article class="bin ${n >= threshold ? "hit" : ""} ${mode ? "processing" : installed ? "upgraded" : ""}" id="bin-${id}" style="--gem-tint:${mineral.color};--slots:${threshold}">
      <div class="bin-pocket" aria-hidden="true">
        <img class="bin-tray" src="${ASSETS}bins/${id}-${level}.png" data-level="${level}" alt="">
        ${mode && state.phase==="sorting" ? `<span class="process-meter" id="meter-${id}">0/${mode.bands[0].at}</span>` : ""}
      </div>
      <div class="bin-spark" aria-hidden="true"></div>
        <div class="bin-head"${premium ? ` title="${premium}"` : ""}>${rawGem(id)}<h3>${mineral.name}</h3>${coinValue(mineral.base, "base-" + id)}
          ${premium ? `<span class="sr-only">${premium}</span>` : ""}</div>
      ${installed && state.phase === "ready" ? `<button type="button" class="process-toggle${mode ? " special" : ""}" data-action="process" data-id="${binId}"
        aria-haspopup="dialog">
        <span class="sr-only">${mineral.name} 전용 통 · </span>${key(index+1)}${mode ? mode.name : "가공 설정"}<span aria-hidden="true">⇄</span>
      </button>` : `<div class="bin-slots" aria-hidden="true"><i style="width:${Math.min(100, n / threshold * 100)}%"></i></div>`}
      <div class="bin-data"><b id="count-${id}">${n}개</b><strong id="multi-${id}">×${formatter.format(last?.multiplier ?? 1)}</strong>${coinValue(last?.revenue ?? 0, "money-" + id)}</div>
    </article>`;
  }

  function ownedIcon(item, installed, ready, state) {
    const label = installed ? `<span class="sr-only">${item.name}</span>` : item.name;
    const paused = OreLinks.suspended(item, state.specialBins);
    const effect = paused ? "결정 절단으로 정지 중. 기본 판매로 전환하면 작동합니다." : effectText(item, state.refeed);
    return `<button type="button" class="owned-icon ${installed ? "line-module" : item.tier}${paused ? " paused" : ""}"
      id="active-${item.id}" aria-description="${effect}" ${ready ? "" : "disabled"}>
      ${toolIcon(item.art ?? item.id)}${label}</button>`;
  }

  function synergyStep(mineral, {sourceId, supplied, factor, unitGain}) {
    const amount = unitGain ? "단가+" + unitGain : factor ? "×" + formatter.format(factor) : "+" + supplied;
    const icon = sourceId === "cascade" ? "<small>전체</small>" : rawGem(mineral);
    const item = sourcesById.get(sourceId);
    const label = OreSorting.mineralById[mineral].name + " · " + item.name;
    return `<span class="synergy-step ${item.tier ? "augment-step" : "gear-step"}${amount.length >= 4 ? " triple" : ""}${unitGain ? " unit-bonus" : ""}"
      data-key="${mineral}/${sourceId}" title="${label}">
      ${toolIcon(item.art ?? item.id, "source-art")}
      <span class="step-name">${item.name}</span>
      <span class="step-units">${icon}<span class="sr-only">${OreSorting.mineralById[mineral].name}</span><b>${amount}</b></span>
    </span>`;
  }

  function synergyView(last) {
    if (!last) return '<div class="synergy-track" id="synergy-track" aria-label="이번 턴 추가 수량과 정산 효과"></div>';
    const best = OreReceipt.report(last).best.mineral;
    const bin = last.bins[best.id];
    const sources = last.contributions[best.id];
    const base = sources.find(s => !s.sourceId)?.supplied ?? 0;
    const extra = sources.filter(s => s.sourceId);
    const awards = last.bonuses.filter(b => b.id === best.id);
    const slots = Math.max(0, visibleSteps - awards.length);
    const shown = [...extra.slice(0, slots), ...awards.slice(-visibleSteps)];
    const rest = extra.slice(slots).reduce((sum,s) => sum + s.supplied, 0);
    return `<div class="synergy-track recap" aria-label="직전 최고 매출 광물의 추가 수량과 정산 효과">
        ${shown.map(s => synergyStep(best.id,s)).join("")}
      </div>
      <div class="synergy-result">
        ${rawGem(best.id)}
        ${extra.length ? `<span>기본 ${base} + 추가 ${bin.count - base}${rest ? ` (기타 ${rest} 포함)` : ""} →</span>` : ""}
        <b>${bin.count}개 ×${formatter.format(bin.multiplier)}</b>${coinValue(bin.revenue)}
      </div>`;
  }

  // Each tick can include several hundred accelerated sales. Keep one live tile per
  // source and mineral and only paint its final delivered count for that frame.
  function updateSynergies(track, additions, reduced, fast) {
    for (const [key, event] of additions) {
      let tile = track.querySelector(`[data-key="${key}"]`);
      const fresh = !tile;
      if (fresh) {
        const full = track.childElementCount === visibleSteps;
        if (full) track.firstElementChild.remove();
        if (!fast && !reduced && additions.size === 1) {
          // A centered row shifts half a slot until the oldest tile leaves.
          const shift = full ? "calc(100% + var(--step-gap))" : "calc(50% + var(--step-gap) / 2)";
          for (const previous of track.children) {
            previous.animate([{translate:shift}, {translate:"0px"}], {duration:90, easing:"ease-out"});
          }
        }
        track.insertAdjacentHTML("beforeend", synergyStep(event.mineral, event));
        tile = track.lastElementChild;
      } else {
        if (event.supplied >= 100) tile.classList.add("triple");
        tile.querySelector("b").textContent = "+" + event.supplied;
      }
      if (reduced || fast) continue;
      const target = fresh ? tile : tile.querySelector(".step-units");
      target.getAnimations().forEach(a => a.cancel());
      target.animate(fresh ? [
        { opacity:0, transform:"translateY(7px) scale(.88)" },
        { opacity:1, transform:"translateY(-2px) scale(1.06)", offset:.62 },
        { opacity:1, transform:"none" },
      ] : [{ transform:"scale(1.24)", color:"#fff" },{ transform:"none" }],
      { duration:fresh ? 205 : 170, easing:"ease-out" });
    }
  }

  function trafficView(state) {
    const last = state.phase === "ready" ? state.history.at(-1) : null;
    const ready = marketAvailable(state.phase);
    return `<section class="station">
      <div class="station-header"><h2>선별 라인</h2><div class="jackpot-goal">★ ${state.threshold}개 JACKPOT ×50</div>
        ${last ? `<button type="button" class="revenue-box receipt-open" data-action="receipt" aria-haspopup="dialog">
          <span class="money-label">직전 매출 ${key("R")}</span><strong>${coinValue(last.revenue,"batch-revenue")}</strong></button>` :
          `<div class="revenue-box"><span class="money-label">이번 매출</span><strong>${coinValue(0,"batch-revenue")}</strong></div>`}
      </div>
      <div class="combo-lane">
        ${synergyView(last)}
        <div id="forecast" class="synergy-track" hidden></div>
        <div id="effect-callout"></div>
        <span id="press-combo" class="press-combo" role="img" hidden></span></div>
      <div id="machine" class="machine" data-belt-phase="loading">
        <div class="line-modules" aria-label="설치한 설비 ${state.owned.length}/${state.capacity}">${state.owned.map(item => ownedIcon(activeGear(state, item), true, ready, state)).join("")}${"<i class='vacant-bay' aria-hidden='true'></i>".repeat(state.capacity - state.owned.length)}</div>
        <img class="stage-hopper" src="assets/pixel/hopper.png" alt="">
        <div id="return-preview" hidden></div>
        <div class="press-drive">${toolIcon("flywheel")}</div>
        <img class="stage-crusher" src="assets/pixel/crusher.png" alt="">
        <div id="rail" class="rail" aria-hidden="true">${toolIcon("roller")}${toolIcon("roller")}</div>
        <div class="press-chamber" aria-hidden="true">
          <span class="piston-rod"></span>
          <img class="stage-piston" src="assets/pixel/piston.png" alt="">
        </div>
        <div id="ore-train" class="ore-train" aria-hidden="true"></div>
        <div id="fracture" class="fracture" aria-hidden="true" hidden><img alt="" class="shard-left"><img alt="" class="shard-right"><span class="revealed"></span></div>
        <div id="press-feedback" class="press-feedback"></div>
        <span id="return-signal" class="return-signal" hidden></span>
        <span class="return-route" aria-hidden="true"></span>
        ${state.phase === "sorting" && state.augments.some(a=>a.mods.roulette)
          ? `<b id="gold-roll" class="gold-roll">${rawGem("pyrite")}<span>×1</span></b>` : ""}
        <div class="machine-caption">${rawGem("rough")}<span id="ore-mode">투입</span><strong id="ore-count">0 / ${RULES.oreCount}</strong>
          ${state.reservation ? `<b class="reserved">${rawGem(state.reservation)} ×3 예약</b>` : ""}
          ${state.carry ? `<b class="reserved" id="stock-label">${rawGem("malachite")} 이월 ${ready ? "+" + state.carry : `<span id="stock-count">0</span>`}</b>` : ""}</div>
      </div>
      <div class="bins" aria-label="광물 분류통">
        ${state.minerals.map((m,i) => binView(state, m, i, last?.bins[m.id])).join("")}
      </div>
      <div class="line-augments" aria-label="활성 증강과 계약">${state.focus ? focusBadge(state) : ""}${state.augments.map(item => ownedIcon(item, false, ready, state)).join("")}</div>
      <div id="owned-detail" role="tooltip" hidden></div>
      <div class="controls"><button type="button" class="action secondary" data-action="shop" aria-haspopup="dialog" ${marketAvailable(state.phase) ? "" : "disabled"}>${toolIcon("shop","sign-icon")}설비 상점 ${key("S")}</button>
        <button type="button" class="odds-toggle" data-action="odds" aria-controls="line-odds" aria-expanded="false">확률표</button>
        ${controlView(state)}</div>
      <div id="line-odds" class="ore-odds" hidden>${oreOdds(state.minerals)}
        ${state.refeed ? `<div class="crystal-odds">자수정 재투입 · ${crystalOdds(state.refeed)}</div>` : ""}
      </div>
    </section>`;
  }

  function controlView(state) {
    if (state.phase === "sorting") {
      return `<button type="button" class="action secondary" data-action="skip">연출 건너뛰기 ${key("Space")}</button>`;
    }
    return `<button type="button" class="action engage" data-action="start">가동 ${key("Space")}</button>`;
  }

  function oreOdds(minerals, preview) {
    const distribution = preview ?? minerals;
    return `<b>${preview ? "구매 후 확률" : "등장 확률"}</b>
      ${distribution.map((m, i) => `<span class="ore-chance">
        ${rawGem(m.id)}<span>${m.name}</span>
        <strong class="${preview && m.chance > minerals[i].chance ? "increased" : ""}">${percent(m.chance)}</strong>
      </span>`).join("")}`;
  }

  function focusBadge(state) {
    const m = state.minerals.find(m=>m.id===state.focus);
    return `<span class="focus-badge" title="${m.name} 광맥 집중 · 이번 스테이지 마감까지">
      ${rawGem(m.id)}${m.name} 집중 ${percent(m.chance)}</span>`;
  }

  function focusBar(state) {
    if (state.focus) return `<div class="focus-bar active">${focusBadge(state)}<span>✓ 마감까지 적용</span></div>`;
    if (state.focusCost === null) return "";
    return `<button type="button" class="focus-bar" data-action="focus" aria-haspopup="dialog">
      <strong><span class="focus-gems">${MINERALS.map(m=>rawGem(m.id)).join("")}</span>광맥 집중 ${key("F")}</strong>
      <span>마감까지 한 광물의 등장 확률 ↑</span>
      <b>${coinValue(state.focusCost)} <span aria-hidden="true">▶</span></b></button>`;
  }

  function showFocus(state) {
    const cost = state.focusCost;
    if (cost === null) return;
    const remaining = state.cash - cost;
    const turns = RULES.roundLength - state.roundTurn + 1;
    const warning = remaining < 0 ? `${money(-remaining)} 부족` :
      state.early && remaining < state.goal ? "계약하면 지금 제출 불가" : "";
    contract.innerHTML = `<header>
      <div><p class="small-label">STAGE ${state.round} · 남은 ${turns}턴</p><h2 id="focus-title">광맥 집중</h2></div>
      <button type="button" class="action secondary" data-back autofocus>상점 ${key("Esc")}</button>
    </header>
    <div class="focus-rules">이번 스테이지에 한 광물만 · 설비 칸 소모 없음</div>
    <div class="focus-choices">
      ${state.minerals.map((m,i)=>{
        const after = run.previewFocus(m.id)[i];
        return `<button type="button" data-vein="${m.id}" aria-pressed="false" style="--ore:${m.color}">
          ${toolIcon(m.id+"-vein","vein-art")}
          <span>${m.name} ${key(i+1)}</span>
          <strong>${percent(m.chance)} → <b>${percent(after.chance)}</b></strong>
        </button>`;
      }).join("")}
    </div>
    <div class="ore-odds" aria-live="polite">${oreOdds(state.minerals)}</div>
    <p class="focus-pricing">최근 가동 평균의 ${RULES.focusAverageRate}% · 최저 ${money(Math.ceil(state.goal*RULES.focusGoalRate/100))}</p>
    <footer>
      <div><small>계약 후 잔액</small>
        ${remaining>=0 ? coinValue(remaining) : ""}
        ${warning ? `<strong class="focus-warn">${warning}</strong>` : ""}
      </div>
      <button type="button" class="action" data-sign disabled><span>광물 선택</span> ${coinValue(cost)}</button>
    </footer>`;
    const sign = contract.querySelector("[data-sign]");
    const choices = contract.querySelectorAll("[data-vein]");
    let selected;
    for (const button of choices) button.onclick = () => {
      if (contract.classList.contains("signed")) return;
      selected = button.dataset.vein;
      for (const option of choices) option.setAttribute("aria-pressed",String(option===button));
      contract.querySelector(".ore-odds").innerHTML = oreOdds(state.minerals,run.previewFocus(selected));
      sign.firstElementChild.textContent = OreSorting.mineralById[selected].name + " 계약";
      sign.disabled = remaining<0;
      audio.paperSlide(0);
    };
    sign.onclick = () => {
      if (!run.focusVein(selected)) return;
      contract.classList.add("signed");
      sign.disabled = true;
      sign.textContent = "✓ 계약 완료";
      audio.shopPurchase(0);
      render();
      announcement.textContent = OreSorting.mineralById[selected].name + " 광맥 집중 계약 완료.";
      setTimeout(()=>{
        contract.close();
        contract.classList.remove("signed");
        market.querySelector("[data-action=close-shop]").focus({preventScroll:true});
      },650);
    };
    contract.querySelector("[data-back]").onclick=()=>{
      if (!contract.classList.contains("signed")) contract.close();
    };
    contract.showModal();
    audio.paperSlide(0);
  }

  contract.addEventListener("cancel", event=>{
    if (contract.classList.contains("signed")) event.preventDefault();
  });

  function slotControls(state) {
    const { owned, capacity, expansionCost, kitInstalled } = state;
    const bays = Array.from({ length: capacity }, (_, i) => {
      const item = owned[i] && activeGear(state, owned[i]);
      return `<span class="bay ${i === capacity - 1 && kitInstalled ? "kit-bay" : ""}" title="${item?.name ?? "빈 칸"}">${item ? toolIcon(item.id) : ""}</span>`;
    });
    return `<div class="bay-status"><b>설비 ${owned.length}/${capacity}</b>
      <div class="bay-strip">${bays.join("")}</div>${kitInstalled ? '<em>장착대 +1</em>' : ""}</div>
      ${expansionCost === null ? `<strong class="bay-limit">직접 확장 완료</strong>` :
        `<button type="button" class="action expand-bay" data-action="expand" ${state.cash < expansionCost ? "disabled" : ""}>
          칸 확장 +1 ${coinValue(expansionCost)}</button>`}`;
  }

  function motorControls(state) {
    if (!state.augments.some(a => a.id === "motor")) return "";
    const targets = state.owned.filter(item => item.motorKey);
    const full = !state.motor && state.owned.length === state.capacity;
    return `<div class="motor-bar">${toolIcon("augments/motor")}<b>대형 모터</b>
      <span>${!targets.length ? "복제 설비 필요" : full ? "빈 칸 1개 필요" : "추가 납품 ×2 · 1칸 사용"}</span>
      ${targets.map(t => `<button type="button" data-action="motor" data-id="${t.id}"
        aria-pressed="${state.motor === t.id}" ${full ? "disabled" : ""}>${t.name}${state.motor === t.id ? " · 해제" : ""}</button>`).join("")}</div>`;
  }

  function swapView(state) {
    const item = state.offers.find(o => o.id === swapChoice.id);
    const old = state.owned.find(o => o.id === swapChoice.retired);
    const preview = old && run.previewSwap(item.id, old.id);
    return `<section class="shop exchange">
      <div class="shop-heading"><h2 id="market-title">소각할 설비 선택</h2>
        <button type="button" class="action secondary" data-action="cancel-swap">취소 ${key("Esc")}</button></div>
      <div class="ore-odds">${oreOdds(state.minerals, preview)}</div>
      <div class="replacement-grid">${state.owned.map(o =>
        `<button type="button" data-action="retire" data-id="${o.id}" aria-pressed="${old === o}">
          ${toolIcon(activeGear(state,o).id)}<b>${o.name}</b><span>${activeGear(state,o).effect}</span></button>`).join("")}</div>
      <div class="shop-footer">
        <div class="swap-summary"><b>${old ? old.name + " 소각" : "기존 설비 1개"} → ${item.name}</b>
        ${linkTicket(state,item,old?.id)}
        <span>${item.effect} · 소각 시 환불 없음</span></div>
        <button type="button" data-action="confirm-swap" class="action" ${old ? "" : "disabled"}>소각 후 구매 ${coinValue(item.cost)}</button>
      </div></section>`;
  }

  function shopView(state, reveal) {
    if (swapChoice) return swapView(state);
    const pages = Math.ceil(state.offers.length / RULES.shopSize);
    const start = shelfPage * RULES.shopSize;
    return `<section class="shop">
      <div class="shop-heading"><h2 id="market-title" class="shop-sign">${toolIcon("shop","sign-icon")}설비 상점</h2>
        <strong class="market-wallet" aria-label="잔액">${coinValue(state.cash, "market-cash")}</strong>
        <button type="button" class="action secondary" data-action="close-shop" autofocus>선별 라인 ${key("Esc")}</button></div>
      <div class="ore-odds" aria-live="polite">${oreOdds(state.minerals)}</div>
      ${focusBar(state)}
      ${pages > 1 ? `<nav class="shelf-pages" aria-label="상품 진열">
        <button type="button" data-action="shelf" data-id="-1" aria-label="이전 진열" ${!shelfPage?"disabled":""}>←</button>
        <b>조기 제출 · 후보 +${state.offers.length-RULES.shopSize}</b>
        <span aria-live="polite">${shelfPage+1} / ${pages}</span>
        <button type="button" data-action="shelf" data-id="1" aria-label="다음 진열" ${shelfPage+1===pages?"disabled":""}>→</button>
      </nav>` : ""}
      <div class="shop-options${reveal ? " reveal-stock" : ""}">
        ${state.offers.length ? "" : "<p>모든 설비를 설치했습니다.</p>"}
        ${state.offers.slice(start, start + RULES.shopSize).map((item, index) => {
          const installed = item.sold;
          const process = PROCESSES[item.id];
          const description = process ? item.effect + " ⇄ " + process.name + " · " + process.effect : item.effect;
          const shortfall = installed ? 0 : Math.max(0, item.cost - state.cash);
          const disabled = installed || shortfall > 0;
          const price = installed ? `<span class="installed-check">✓ 구매 완료</span>` : coinValue(item.cost);
          const status = installed ? '<span class="sold-stamp" aria-hidden="true">SOLD OUT</span>'
            : shortfall ? `<span class="shop-shortfall">${coinValue(shortfall)} 부족</span>`
            : item.needsSwap ? '<span class="swap-tag">교체</span>' : "";
          return `<button type="button" class="shop-card ${installed ? "purchased" : ""}" style="--slot:${index}"
              data-action="buy" data-id="${item.id}" title="${description}" ${disabled ? "disabled" : ""}>
            <span class="shop-card-top">${price}${key(index + 1)}</span>
            <span class="equipment-plate">${toolIcon(item.id)}${status}${linkTicket(state,item)}</span>
            <span class="shop-card-title">${item.name}</span>
            <span class="shop-card-effect effect-row">${process ? `기본가 +3 ⇄ ${process.name}<small>${process.brief}</small>` : item.effect}${item.slots ? ` · 평균의 ${RULES.kitRate}% 이상` : ""}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="shop-footer">
        ${slotControls(state)}
        <button type="button" class="action reroll-button" data-action="shop-reroll" ${state.canRerollShop ? "" : "disabled"}>${rerollIcon}상품 리롤 ${state.shopRerollCost ? coinValue(state.shopRerollCost) : "무료"}</button>
      </div>
      ${motorControls(state)}
      <small class="shop-info">${state.history.length ? `최근 ${Math.min(state.history.length, RULES.roundLength)}턴 평균 ${money(Math.round(state.average))} · ` : ""}${state.expansionCost !== null ? `확장 ${state.expansionRate}% (최저 ${money(state.expansionFloor)}) · ` : ""}
        설비 3개마다 다음 턴부터 가격 2배${state.augments.some(a=>a.id==="dual") ? " · 이중 승인 −2칸" : ""}${state.augments.some(a=>a.id==="clearance") ? ` · 재고 털이 +${Math.min(3,state.paidRolls)}개` : ""}</small>
    </section>`;
  }

  function awardText(bonus) {
    return bonus.unitGain ? " 단가 +" + bonus.unitGain : " ×" + formatter.format(bonus.factor);
  }

  function sourceBadge(id, label) {
    const item = sourcesById.get(id);
    return `<span class="receipt-source">${toolIcon(item.art ?? id)}${item.name} <b>${label}</b></span>`;
  }

  function rateDetails(subtotal) {
    const {priceStart, priceSteps, price, factorStart, factorSteps, multiplier} = subtotal;
    if (!subtotal.count || !(priceSteps.length || factorSteps.length)) return "";
    const badges = steps => steps.map(s=>sourceBadge(s.sourceId,s.op+formatter.format(s.value))).join("");
    const label = priceSteps.length && factorSteps.length ? "단가·배율" : priceSteps.length ? "단가" : "배율";
    return `<details class="receipt-rates"><summary>${label} 계산</summary>
      ${priceSteps.length ? `<div>${money(priceStart)} ${badges(priceSteps)} = ${money(price)}</div>` : ""}
      ${factorSteps.length ? `<div>배율 ${factorStart} ${badges(factorSteps)} = ${formatter.format(multiplier)}</div>` : ""}
    </details>`;
  }

  function receiptRow(row, open) {
    const {mineral, bin, initial, extra, sources, awards, subtotal, missed} = row;
    const excess = subtotal.units - subtotal.count;
    return `<details name="receipt-rows" class="receipt-row" ${open?"open":""}>
      <summary>
        <span>${rawGem(mineral.id)}${mineral.name}</span>
        <span>${bin.count}개</span>
        <span>×${formatter.format(bin.multiplier)}</span>
        ${coinValue(bin.revenue)}
      </summary>
      <div class="receipt-detail">
        <div class="receipt-units">기본 ${initial}개 + 추가 ${extra}개 <b>→ ${bin.count}개</b></div>
        ${sources.length ? `<div class="receipt-sources">${sources.map(s=>sourceBadge(s.sourceId,"+"+s.supplied)).join("")}</div>` : ""}
        ${rateDetails(subtotal)}
        ${excess ? `<div class="overflow-note">초과 생산 · ${bin.count-10}개를 3배로 계산해 ${subtotal.units}개분 정산</div>` : ""}
        <div class="receipt-line">
          <span>${subtotal.units}개 × ${money(subtotal.price)} × ${formatter.format(subtotal.multiplier)}</span>
          ${coinValue(subtotal.revenue)}
        </div>
        ${awards.map(b=>`<div class="receipt-line">${sourceBadge(b.sourceId,awardText(b))}${coinValue(b.price,"","+")}</div>`).join("")}
        ${missed ? `<div class="missed-mode">${sourceBadge(missed.id,"미발동")}${missed.brief}</div>` : ""}
      </div>
    </details>`;
  }

  function stepReceipt(delta) {
    const {history} = run.snapshot();
    const next = history[history.findIndex(b=>b.turn===Number(receipt.dataset.turn))+delta];
    if (next) showReceipt(next.turn);
  }

  function showReceipt(turn) {
    const {phase,history} = run.snapshot();
    if (phase === "sorting" || !history.length) return;
    const last = history.at(-1);
    const batch = turn === undefined ? last : history.find(b=>b.turn===Number(turn));
    if (!batch) return;
    const {rows,best,stage,turn:within} = OreReceipt.report(batch);
    const current = receipt.querySelector("[data-page]:focus")?.dataset.page;
    receipt.dataset.turn = batch.turn;
    receipt.innerHTML = `<header>
      <div><span>STAGE ${stage} · ${within}턴</span><h2 id="receipt-title">매출 명세서</h2></div>
      <button type="button" class="action secondary" data-close autofocus>닫기 ${key("Esc")}</button>
    </header>
    <div class="receipt-total"><span>잭팟 ${batch.jackpots}회 · 재투입 ${formatter.format(batch.recycled)}개</span>${coinValue(batch.revenue)}</div>
    <section class="receipt-rows" aria-label="광물별 매출">
      ${rows.map(row=>receiptRow(row,row===best)).join("")}
    </section>
    <footer>
      <button type="button" data-page="-1" ${batch.turn===1?"disabled":""}>← 이전</button>
      <b aria-live="polite">${history.indexOf(batch)+1} / ${history.length}회${batch.skipped ? ` · ${batch.skipped}턴 생략` : ""}</b>
      <button type="button" data-page="1" ${batch===last?"disabled":""}>다음 →</button>
    </footer>`;
    if (!receipt.open) {
      hideDetail();
      receipt.showModal();
    } else {
      const button = receipt.querySelector(`[data-page="${current}"]:enabled`);
      (button ?? receipt.querySelector("[data-close]")).focus({preventScroll:true});
    }
    receipt.scrollTop = 0;
    audio.paperSlide(0);
  }

  function peakView(history) {
    const peak = OreReceipt.peak(history);
    if (!peak) return "";
    return `<section class="peak-view" aria-label="턴별 매출">
      <button type="button" class="peak-link" data-action="receipt" data-id="${peak.turn}" aria-haspopup="dialog">
        최고 매출 · ${peak.turn}턴 ${coinValue(peak.revenue)} <span aria-hidden="true">↗</span>
      </button>
      <div class="turn-chart">${history.map(b=>`<button type="button" data-action="receipt" data-id="${b.turn}"
        class="${b===peak?"peak-bar":""}" style="--height:${b.revenue/peak.revenue*100}%"
        title="${b.turn}턴 · ${money(b.revenue)}" aria-label="${b.turn}턴 매출 ${money(b.revenue)}" aria-haspopup="dialog">
        <i></i><span>${b.turn}</span>
      </button>`).join("")}</div>
    </section>`;
  }

  function runLength(history) {
    const skipped = history.reduce((n,b)=>n+(b.skipped ?? 0),0);
    return `${history.length}회 가동${skipped ? ` · ${skipped}턴 생략` : ""}`;
  }

  function historyView(state) {
    if (!state.history.length) return "";
    return `<details class="history">
      <summary>가동 기록 <span>${runLength(state.history)}</span></summary>
      <div class="log-wrap"><table><thead><tr><th>턴</th><th>매출 명세서</th><th>잭팟</th><th>가장 많이 모은 광물</th><th>구매한 설비</th></tr></thead>
      <tbody>${[...state.history].reverse().map(batch =>
        `<tr><td>${batch.turn}${batch.skipped ? ` · 조기 제출 (${batch.skipped}턴 생략)` : ""}</td>
          <td><button type="button" class="log-receipt" data-action="receipt" data-id="${batch.turn}"
            aria-label="${batch.turn}턴 매출 ${money(batch.revenue)} 명세서" aria-haspopup="dialog" ${state.phase==="sorting"?"disabled":""}>
            ${coinValue(batch.revenue)} <span aria-hidden="true">↗</span></button></td>
          <td>${batch.jackpots}회${batch.recycled ? ` · 재투입 ${formatter.format(batch.recycled)}` : ""}</td>
          <td>${MINERALS.filter(m => batch.bins[m.id].count === batch.largestBatch).map(m => m.name + " " + batch.largestBatch + "개 ×" + formatter.format(batch.bins[m.id].multiplier)).join(", ")}</td>
          <td>${batch.purchases.map(item => item.name).join(", ") || "—"}${batch.closingPurchases?.length ? ` · 마감 전 ${batch.closingPurchases.map(item=>item.name).join(", ")}` : ""}</td></tr>`
      ).join("")}</tbody></table></div>
    </details>`;
  }

  function endingView(state) {
    const success = state.phase === "complete";
    const reason = state.stageRevenue < state.checkpoint.goal && state.cash < state.checkpoint.goal
      ? "매출·잔액 부족" : state.stageRevenue < state.checkpoint.goal ? "매출 부족" : "잔액 부족";
    return `<section class="ending">
      <div class="ending-icon" aria-hidden="true">${toolIcon(success ? "trophy" : "breakdown")}</div>
      <p class="small-label">STAGE ${state.round} · ${runLength(state.history)}</p>
      <h1>${success ? "5스테이지 클리어!" : state.round > RULES.finalRound ? "무한 도전 종료" : "목표 미달"}</h1>
      <div class="final-totals">
        <div>${success ? "제출 완료" : "목표 금액"}${coinValue(state.checkpoint.goal)}</div>
        <div>${success ? "남은 잔액" : reason}${coinValue(success ? state.cash : state.checkpoint.missing)}</div>
      </div>
      ${peakView(state.history)}
      <div class="closing-actions">
        ${success ? '<button type="button" class="action" data-action="endless">무한 모드 계속</button>' : ""}
        <button type="button" class="action" data-action="retry">같은 시드 다시 ${key("Enter")}</button>
        <button type="button" class="action secondary" data-action="new-seed">새 판 ${key("Space")}</button>
      </div>
    </section>${historyView(state)}`;
  }

  function render(focus = false, revealStock = false) {
    const state = run.snapshot();
    if (market.open && !marketAvailable(state.phase)) market.close();
    seedLabel.textContent = atHome ? "" : "시드 " + state.seed;
    const openLog = !!app.querySelector(".history[open]");
    const showOdds = !!app.querySelector('#line-odds:not([hidden])');
    app.dataset.phase = atHome ? "home" : state.phase;
    app.dataset.turn = state.turn;
    if (atHome) {
      app.innerHTML = homeView();
    } else if (selectingAugment(state.phase)) {
      app.innerHTML = (state.phase === "opening" ? "" : summaryView(state)) + augmentView(state);
      dealAugmentSheets(app.querySelector(".augment-file"), state.phase === "reward");
    } else if (state.phase === "complete" || state.phase === "failed") {
      app.innerHTML = endingView(state);
      if (!motionPreference.matches && state.phase === "complete") {
        const icon = app.querySelector(".ending-icon");
        playPixelFx(icon, "sunburst", "trophy-light", 2700);
        playPixelFx(icon, "confetti", "prize-rain", 2100);
      }
    } else {
      app.innerHTML = summaryView(state) + trafficView(state) + historyView(state);
      if (showOdds) setOddsVisible(true);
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

  function setOddsVisible(visible) {
    read("line-odds").hidden = !visible;
    app.querySelector("[data-action=odds]").setAttribute("aria-expanded", String(visible));
  }

  function refreshMarket(state, reveal = false) {
    const current = document.activeElement;
    const scroll = market.querySelector(".shop")?.scrollTop ?? 0;
    market.innerHTML = shopView(state, reveal);
    if (swapChoice) {
      const selected = market.querySelector('[aria-pressed="true"]');
      (selected ?? market.querySelector("[data-action=cancel-swap]")).focus({preventScroll:true});
      if (selected) market.querySelector(".shop").scrollTop = scroll;
      return;
    }
    market.querySelector(".shop").scrollTop = scroll;
    const odds = market.querySelector(".ore-odds");
    const shelf = market.querySelector(".shop-options");
    function previewOdds() {
      const card = shelf.querySelector(".shop-card:hover") ?? shelf.querySelector(".shop-card:focus-visible");
      const item = state.offers.find(offer => offer.id === card?.dataset.id);
      const id = item?.preview ? item.id : "";
      if ((odds.dataset.preview ?? "") === id) return;
      odds.dataset.preview = id;
      odds.innerHTML = oreOdds(state.minerals, item?.preview);
    }
    for (const card of shelf.querySelectorAll(".shop-card")) {
      for (const event of ["pointerenter", "pointerleave", "focus", "blur"]) {
        card.addEventListener(event, previewOdds);
      }
    }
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

  function revealInstallations() {
    // Purchases have already settled. Give each new module its own latch on return.
    let delay = 0;
    for (const id of pendingInstallations) {
      const module = read("active-" + id);
      if (!module || motionPreference.matches) continue;
      module.animate([
        { opacity: 0, transform: "translateY(-16px)" },
        { opacity: 1, transform: "translateY(3px)", backgroundColor: "#ffcf6b", offset: .38 },
        { transform: "translateY(-2px)", offset: .6 },
        { transform: "none" },
      ], { duration: 460, delay, fill: "backwards" });
      playPixelFx(module, "card-select", "module-snap", 390, { delay: delay + 140 });
      delay += 60;
    }
    pendingInstallations.clear();
  }

  function showRound(state, won = false) {
    const banner = read("turn-banner");
    banner.innerHTML = `<div class="turn-title ${won ? "round-win" : ""}"><strong>STAGE ${state.round} ${won ? "승리" : "START"}</strong>
      ${won ? `<span>목표 금액 ${coinValue(state.checkpoint.goal)} 제출</span>` : ""}</div>`;
    const title = banner.firstElementChild;
    const frames = motionPreference.matches
      ? [{ opacity: 0 }, { opacity: 1, offset: .24 }, { opacity: 1, offset: .74 }, { opacity: 0 }]
      : [
        { transform: "translateX(-70vw)", opacity: .5, easing: "cubic-bezier(.18,.8,.22,1.1)" },
        { transform: "translateX(0)", opacity: 1, offset: .39 },
        { transform: "translateX(0)", opacity: 1, offset: .79 },
        { transform: "translateX(10vw)", opacity: 0 },
      ];
    if (won) {
      const result = app.querySelector(".round-result");
      result?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 130, delay: 1020, fill: "backwards" });
      if (!motionPreference.matches) playPixelFx(banner, "confetti", "stage-confetti", 820, { delay: 330 });
    }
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
      duration, delay, easing: `steps(${PIXELFX_FRAMES - 1})`, fill: "backwards",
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
    writeAmount(revenue, amount);
    // Preview only the coins already delivered. settle() books them once.
    const salesBox = read("stage-sales").closest(".stage-status");
    const goal = Number(salesBox.dataset.goal);
    const sales = Number(salesBox.dataset.sales) + amount;
    read("stage-sales").textContent = formatter.format(sales);
    salesBox.dataset.funded = sales >= goal;
    read("goal-progress").style.width = Math.min(100,sales/goal*100) + "%";
    if (coinCount && !document.hidden) audio.collectCoins(coinCount);
    if (coinCount && !motionPreference.matches) {
      const total = revenue.parentElement;
      total.getAnimations().forEach(animation => animation.cancel());
      total.animate([
        { transform: "scale(1.23)" },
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
    const target = revenue.parentElement.querySelector(".coin").getBoundingClientRect();
    const bounds = station.getBoundingClientRect();
    const press = station.querySelector(".stage-crusher").getBoundingClientRect();
    // Leave the left side free for the receipt and the middle clear for the piston.
    const startX = press.left + press.width * .79;
    const startY = press.top + press.height * .52;
    const dx = target.left + target.width / 2 - startX;
    const dy = target.top + target.height / 2 - startY;
    const rightOfPress = Math.min(dx, Math.max(press.right + 20 - startX, dx - 13));
    const atPressTop = press.top + 6 - startY;
    const flight = document.createElement("span");
    flight.className = "revenue-flight";
    flight.style.left = (startX - bounds.left - station.clientLeft) + "px";
    flight.style.top = (startY - bounds.top - station.clientTop) + "px";
    station.append(flight);
    const count = rewardCoinCount(event.price);
    const duration = 350;
    for (let i = 0; i < count; i++) {
      const order = i / (count - 1);
      const spread = (order - .5) * Math.min(38 + count * 2, Math.max(18, dx));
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
        { opacity: 1, transform: `translate(${dx*.38 + spread}px, ${-rise}px) scale(1.08)`, offset: .26 },
        { opacity: 1, transform: `translate(${rightOfPress + spread * .1}px, ${atPressTop + rise * .15}px)`, offset: .6 },
        { opacity: 1, transform: `translate(${dx}px, ${dy + 26}px) scale(.8)`, offset: .84 },
        { opacity: .86, transform: `translate(${dx}px, ${dy}px) scale(.54)`, offset: 1 },
      ], { duration, delay, fill: "both", easing: "ease-in" });
    }
  }

  function showFactor(event) {
    const badge = read("press-combo");
    const milestone = event.jackpot || event.capped;
    if (!milestone && badge.classList.contains("jackpot") && badge.getAnimations().length) return;
    badge.getAnimations().forEach(a => a.cancel());
    badge.hidden = false;
    badge.classList.toggle("jackpot", milestone);
    badge.classList.toggle("limit-reached", event.capped);
    badge.innerHTML = rawGem(event.mineral) + (event.jackpot ? "JACKPOT!" : event.count + "개") + " ×" + formatter.format(event.multiplier);
    badge.setAttribute("aria-label", OreSorting.mineralById[event.mineral].name + " " + badge.textContent);
    if (milestone && !motionPreference.matches) {
      playPixelFx(badge.parentElement, "jackpot", "jackpot-burst", 940);
    }
    const frames = motionPreference.matches ? [{ opacity: 1 }, { opacity: 1 }] : [
      { opacity: 1, transform: "scale(.83)" }, { opacity: 1, transform: "scale(1.1)", offset: .13 },
      { opacity: 1, transform: "scale(1)", offset: .29 }, { opacity: 1, offset: .83 }, { opacity: 0 },
    ];
    badge.animate(frames, { duration: milestone ? 1450 : 860 }).onfinish = () => {
      if (!badge.getAnimations().length) badge.hidden = true;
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
      if (!event.fromCarry) playPixelFx(feedback, "coin-pop", "coin-pop-fx", 295);
      const tray = bin.querySelector(".bin-tray");
      tray.getAnimations().forEach(a => a.cancel());
      tray.animate([
        { transform: "translateY(3px) scale(1.08,.87)" },
        { transform: "translateY(-4px) scale(.94,1.1)", offset: .35 },
        { transform: "none" },
      ], { duration: 240, easing: "ease-out" });
      if (event.jackpot) playPixelFx(bin.querySelector(".bin-pocket"), "card-select", "tray-reward", 700);
      spark.animate([
        { transform: "scale(.58)", opacity: Math.min(1, .67 + boost * .052) },
        { transform: `scale(${1.04 + boost * .115})`, opacity: 0 },
      ], { duration: 290 + boost * 18, easing: "ease-out" });
    }

    if (event.fromCarry) return;
    // A low-value sale can follow the jackpot by one tenth of a second.
    // Keep the bigger receipt legible for its whole flight.
    const previous = feedback.querySelector(".landing-coins");
    if (!event.jackpot && previous?.classList.contains("big-win")) return;
    previous?.remove();
    const payout = document.createElement("span");
    payout.className = "landing-coins";
    payout.classList.toggle("big-win", event.jackpot);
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
    payout.animate(frames, { duration: event.jackpot ? 900 : reduced ? 400 : 520, easing: "ease-out" }).onfinish = () => payout.remove();
  }

  function updateProcessMeter(event) {
    const meter = read("meter-" + event.mineral);
    if (!meter || event.adjustment) return;
    const mode = PROCESSES[event.mineral + "-bin"];
    // A delivery from an augment, a duplicate or a return is never a basic rock.
    if (mode.copiesRaw && event.sourceId) return;
    const count = mode.copiesRaw ? event.supplied : event.count;
    const band = OreSorting.processBand(mode, count);
    if (mode.id === "fresh") meter.classList.toggle("boundary", count === mode.bands[1].at-1);
    const text = mode.id === "fresh" && count >= mode.bands[0].at-1 && count < mode.bands[1].at
      ? `${mode.bands[0].at}~${mode.bands[1].at-1} ×${mode.bands[0].value}`
      : !band ? count + "/" + mode.bands[0].at
      : band.value ? (mode.copiesRaw ? "+" : "×") + band.value : "초과";
    const state = !band ? "waiting" : band.value ? "lit" : "over";
    if (meter.textContent === text && meter.dataset.state === state) return;
    meter.textContent = text;
    meter.dataset.state = state;
    if (band?.value && !motionPreference.matches) {
      meter.getAnimations().forEach(a=>a.cancel());
      meter.animate([{scale:1.48, backgroundColor:"#fff5b3"}, {scale:1}], {duration:280,easing:"ease-out"});
    }
  }

  function showSale(event, recent, threshold) {
    updateProcessMeter(event);
    const revenue = read("batch-revenue");
    if (recent && !event.fromCarry && !motionPreference.matches) flyRevenue(revenue, event);
    else updateRevenue(revenue, event.totalRevenue, recent ? rewardCoinCount(event.price) : 0);
    for (const [id, value] of Object.entries(event.updated)) {
      const bin = read("bin-" + id);
      bin.classList.toggle("hit", value.count >= threshold);
      bin.classList.toggle("near", value.count === threshold - 1);
      const tray = bin.querySelector(".bin-tray");
      const level = binLevel(value.count, threshold);
      if (level !== Number(tray.dataset.level)) {
        tray.dataset.level = level;
        tray.src = ASSETS + "bins/" + id + "-" + level + ".png";
      }
      bin.querySelector(".bin-slots i").style.width = Math.min(100, value.count / threshold * 100) + "%";
      const predicted = bin.querySelector(".predicted-slots");
      if (predicted) {
        const filled = value.count - Number(predicted.style.getPropertyValue("--offset"));
        for (let i=0; i<filled && predicted.lastElementChild; i++) predicted.lastElementChild.remove();
        if (!predicted.childElementCount) predicted.remove();
        else if (filled > 0) {
          predicted.style.setProperty("--offset",value.count);
          predicted.classList.add("triggered");
        }
      }
      read("base-" + id).textContent = formatter.format(value.price);
      read("count-" + id).textContent = value.count + "개";
      read("multi-" + id).textContent = "×" + formatter.format(value.multiplier);
      writeAmount(read("money-" + id), value.revenue);
    }
    if (!recent) return;
    showLanding(read("bin-" + event.destination), event, event.count);
    if (event.effects.length || event.returned) {
      const names = [];
      const icons = [];
      for (const id of new Set(event.effects)) {
        const active = read("active-" + id);
        if (!active) continue;
        if (!event.adjustment && id !== event.sourceId) {
          names.push(active.textContent.trim());
          icons.push(active.querySelector("img").cloneNode());
        }
        active.getAnimations().forEach(a => a.cancel());
        if (!motionPreference.matches) active.animate([{ backgroundColor: "#ffbf3d", scale: 1.12 }, { scale: 1 }], { duration: 440 });
      }
      if (!names.length && !event.returned) return;
      const callout = read("effect-callout");
      callout.getAnimations().forEach(a => a.cancel());
      const extra = event.returned ? " ↶ 재투입 " + event.returned : "";
      callout.replaceChildren(...icons.slice(0, 3), names.join(" + ") + extra);
      callout.animate([{ opacity: 1 }, { opacity: 1, offset: .76 }, { opacity: 0 }], { duration: 1050 });
    }
  }

  function flightFor(station, machine, event, launchTick) {
    const source = machine.getBoundingClientRect();
    const destination = read("bin-" + event.destination).querySelector(".bin-pocket").getBoundingClientRect();
    const bounds = station.getBoundingClientRect();
    const x = source.left + source.width * TIMING.crusher - bounds.left;
    const y = source.top + source.height * .66 - bounds.top;
    const dx = destination.left + destination.width * .5 - bounds.left - x;
    const dy = destination.top + destination.height * .48 - bounds.top - y;
    const gem = document.createElement("span");
    gem.className = "flying-gem";
    gem.setAttribute("aria-hidden", "true");
    gem.style.left = Math.round(x - station.clientLeft) + "px";
    gem.style.top = Math.round(y - station.clientTop) + "px";
    gem.innerHTML = rawGem(event.mineral);
    station.append(gem);
    return { gem, dx, dy, launchTick };
  }

  function forecastView(hint) {
    const {mineral,source,extra,jackpot,chances,range,warning} = hint;
    const item = sourcesById.get(source);
    const icon = item ? toolIcon(item.art ?? (item.bands ? mineral+"-bin" : item.id)) : "";
    const amount = chances ? `↶ +${chances.length}` : range ? (warning ? "구간 이탈" : range) : `+${extra}`;
    return `<div class="prediction${warning?" warning":""}">
      <span>${rawGem(mineral)} +1</span>
      ${item ? `→ <span>${icon}<small>${item.name}</small> ${amount}</span>` : ""}
      ${jackpot ? "<strong>→ ★ ×50</strong>" : ""}
    </div>`;
  }

  function lightToPress(mineral, machine) {
    const start = read("bin-"+mineral).querySelector(".bin-slots").getBoundingClientRect();
    const end = machine.querySelector(".stage-piston").getBoundingClientRect();
    const spark = document.createElement("i");
    spark.className = "last-spark";
    spark.style.left = start.left + start.width/2 + "px";
    spark.style.top = start.top + "px";
    document.body.append(spark);
    const dx = end.left+end.width/2-start.left-start.width/2;
    spark.animate([{transform:"scale(.45)"},{transform:`translate(${dx}px,${end.bottom-start.top}px) scale(1.3)`}],
      {duration:150,easing:"ease-in"}).onfinish = () => spark.remove();
  }

  function startSorting() {
    const events = run.startSorting();
    if (!events) return;
    read("turn-banner").replaceChildren();
    const timeline = new BatchTimeline(events);
    if (!motionPreference.matches) {
      for (const id of ["press-break", "coin-pop", "coin-flight", "spark", "dust", "jackpot"]) {
        const image = new Image();
        image.src = "assets/fx/" + id + ".png";
        void image.decode().catch(() => {});
      }
    }
    audio.beginBatch();
    skipRequested = false;
    render();
    announcement.textContent = timeline.rockCount ? "투입구에서 원석 10개가 차례로 나옵니다." : "공작석 이월분을 정산합니다.";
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
    const stockLabel = read("stock-label");
    const stockCount = read("stock-count");
    const returnSignal = read("return-signal");
    const track = read("synergy-track");
    const gold = read("gold-roll");
    if (!timeline.rockCount) {
      machine.querySelector(".machine-caption").replaceChildren(stockLabel);
      gold?.remove();
    }
    let cascadeShown = false;
    const additions = new Map();
    const flights = new Map();
    const reduced = motionPreference.matches;
    const setup = run.snapshot();
    const { seed, turn, threshold } = setup;
    const forecast = new OreForecast([...setup.augments, ...setup.owned.map(o=>activeGear(setup,o))], setup.motor);
    const preview = read("forecast");
    const silhouettes = read("return-preview");
    const sounded = new Set();
    let shown = "";
    let priorityUntil = -1;
    let holdAt = !reduced && timeline.rockCount === RULES.oreCount
      ? timeline.crackTick(RULES.oreCount) - TIMING.pistonDrop : Infinity;

    function showForecast(tick, frame, hold) {
      const hint = timeline.rockCount && !frame.stock ? forecast.current() : null;
      const token = hint ? `${hint.mineral}/${hint.count}/${hint.source ?? "jackpot"}` : "";
      if (shown !== token) {
        if (hint) station.querySelector(".predicted-slots")?.remove();
        shown = token;
        preview.innerHTML = hint ? forecastView(hint) : "";
        if (hint) {
          const {mineral,count,extra,chances} = hint;
          if (count < threshold) {
            const slots = document.createElement("span");
            slots.className = "predicted-slots";
            slots.style.setProperty("--offset",count);
            slots.innerHTML = "<b></b>" + "<em></em>".repeat(Math.min(extra,threshold-count-1));
            read("bin-"+mineral).querySelector(".bin-slots").append(slots);
          }
          if (chances) silhouettes.innerHTML = chances.map(chance=>`<span>${rawGem("rough")}${percent(chance)}</span>`).join("");
          if (!sounded.has(token) && !reduced && !frame.fast && !document.hidden && !hint.warning)
            audio.anticipate();
          sounded.add(token);
        }
      }
      silhouettes.hidden = !hint?.chances || frame.fast;
      preview.hidden = !hint || frame.fast || tick < priorityUntil;
      track.hidden = !preview.hidden;
      if (hold && hint && !frame.fast && !document.hidden) {
        started += 150;
        lightToPress(hint.mineral, machine);
      }
    }
    const hopper = machine.querySelector(".stage-hopper");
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
    let refeedChance;
    let returnedIndex = 0;
    let lastStatus = "";
    let stockPulse = -Infinity;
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
        + (result.capped ? " 광물 999개 정산." : "")
        + (state.phase === "ready" ? " " + state.turn + "턴 가동 준비." : "")
        + (state.phase === "buildup" ? " 증강을 선택하세요." : "")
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
      let tick = Math.min(timeline.endTick, Math.floor(timeline.playbackTick(visualTick)));
      const hold = tick >= holdAt && tick < holdAt + TIMING.pistonDrop;
      if (hold) tick = holdAt;
      if (tick >= holdAt) holdAt = Infinity;
      if (tick <= previousTick) { requestAnimationFrame(draw); return; }
      previousTick = tick;
      const frame = timeline.frame(tick);
      if (stockLabel) stockLabel.hidden = !frame.stock && !!timeline.rockCount;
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
      if (!reduced) machine.style.setProperty("--turn", (travelPx * 2.6 % 360) + "deg");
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
      const latest = onReturnBelt.at(-1)?.index ?? 0;
      if (latest > returnedIndex) {
        returnedIndex = latest;
        if (!reduced && !frame.fast && !document.hidden) {
          hopper.animate([
            { translate: "0 -5px", filter: "brightness(1.45)" },
            { translate: "0 2px", offset: .46 },
            { translate: "none" },
          ], { duration: 205, easing: "ease-out" });
          playPixelFx(machine, "card-select", "refeed-flash", 260);
        }
      }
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
        if (!reduced && !document.hidden && (loaded === 1 || loaded === RULES.oreCount)) {
          playPixelFx(machine, "dust", "feed-dust", 390, { delay: 82 });
        }
      }
      const fastSales = new Map();
      let lastFastSale;
      let capEvent;
      let lastNormalCombo;
      let jackpot;
      while (timeline.cues[cueIndex]?.tick <= tick) {
        const cue = timeline.cues[cueIndex++];
        // A launched gem is already visible before it lands. Never inspect the next crack.
        if (cue.kind !== "sale" || cue.event.fromCarry || cue.event.adjustment) forecast.reveal(cue.event);
        const age = tick - cue.tick;
        const audible = !frame.fast && !document.hidden && age < TIMING.saleGap;
        if (cue.kind === "crack") {
          cracks = cue.event.index;
          if (gold && cue.event.roulette != null) {
            gold.lastElementChild.textContent = cue.event.roulette ? "×" + cue.event.roulette : "미당첨";
            gold.classList.toggle("struck", cue.event.mineral === "pyrite");
          }
          refeedChance = cue.event.refeedChance;
          crackedAt = cue.tick;
          if (!frame.fast) {
            if (audible) audio.crack(cracks);
            if (!reduced && audible) {
              playPixelFx(machine, "press-break", "press-break-fx", 255);
              playPixelFx(machine, "spark", "press-spark", 208);
            }
            for (const shard of shards) shard.src = rockArt(cracks);
            reveal.innerHTML = rawGem(cue.event.mineral);
          }
        } else if (cue.kind === "launch" && !reduced && !frame.fast) {
          flights.set(cue.launch, flightFor(station, machine, cue.event, cue.launch));
        } else if (cue.kind === "sale") {
          const sale = cue.event;
          if (stockCount && sale.fromCarry && sourcesById.get(sale.sourceId)?.mods.carry) {
            stockCount.textContent = "+" + sale.supplied;
          }
          if (sale.capped) capEvent = sale;
          if (sale.sourceId) additions.set(sale.mineral + "/" + sale.sourceId, sale);
          if (sale.adjustment) {
            const sourceId = sale.effects[0];
            if (sourceId === "roulette" && gold) gold.remove();
            if (sourceId !== "cascade" || !cascadeShown) {
              additions.set(sale.mineral + "/" + sourceId, {...sale, sourceId});
              if (sourceId === "cascade") cascadeShown = true;
            }
          }
          flights.get(cue.launch)?.gem.remove();
          flights.delete(cue.launch);
          refeedStarted ||= cue.event.returned > 0;
          if (cue.event.jackpot && !document.hidden) jackpot = cue.event;
          if (frame.fast || sale.fromCarry) {
            fastSales.set(cue.event.destination, cue);
            lastFastSale = cue;
          } else {
            const recent = !document.hidden && age < TIMING.saleGap * 3;
            showSale(cue.event, recent, threshold);
            if (recent && (cue.level >= 3 || sale.adjustment)) lastNormalCombo = cue;
            audio.land(cue.level, audible);
          }
        }
      }
      if (additions.size) {
        priorityUntil = tick + TIMING.feedTicks;
        updateSynergies(track, additions, reduced, frame.fast);
        additions.clear();
      }
      showForecast(tick, frame, hold);
      if (cueIndex === timeline.cues.length && !station.classList.contains("settled")) {
        station.classList.add("settled");
        station.querySelector(".predicted-slots")?.remove();
      }
      machine.dataset.cracks = cracks;
      if (!loading && timeline.rockCount) {
        oreMode.textContent = cracks > RULES.oreCount ? "재파쇄" : "파쇄";
        oreCount.textContent = cracks > RULES.oreCount
          ? formatter.format(cracks - RULES.oreCount) : cracks + " / " + RULES.oreCount;
      }
      const capped = !!capEvent;
      for (const cue of [...fastSales.values()].sort((a,b) => a.tick - b.tick)) {
        const pulse = cue.event.fromCarry && (tick - stockPulse >= 12 || !!jackpot);
        const recent = (capped || cue.event.adjustment || pulse) && cue === lastFastSale && !document.hidden;
        if (pulse && recent) {
          stockPulse = tick;
          audio.land(cue.level, true);
        }
        showSale(cue.event, recent, threshold);
      }
      const combo = lastFastSale ?? lastNormalCombo;
      if (capped || jackpot) {
        audio.jackpot();
        showFactor(capEvent ?? jackpot);
      } else if (combo && (!frame.fast || combo.event.adjustment || combo.event.count % 5 === 0)) showFactor(combo.event);
      if (capped) {
        machine.dataset.capped = "true";
        announcement.textContent = OreSorting.mineralById[capEvent.mineral].name + " 999개. 연쇄를 정산합니다.";
      }
      const status = machine.dataset.capped === "true" ? "정산 중"
        : refeedChance !== undefined ? `재투입 · 자수정 ${percent(refeedChance)}`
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
        const arc = -Math.min(218, 85 + Math.abs(flight.dx) * .18) * time * (1 - time);
        flight.gem.style.transform = `translate(${Math.round(flight.dx * time)}px, ${Math.round(flight.dy * time + arc)}px)`;
      }
      if (tick >= timeline.endTick) finish();
      else requestAnimationFrame(draw);
    }
    requestAnimationFrame(draw);
  }

  function purchase(id, retired) {
    if (!run.buy(id, retired)) return;
    swapChoice = null;
    if (retired) pendingInstallations.delete(retired);
    const state = run.snapshot();
    if (!state.bought.slots) pendingInstallations.add(id);
    announcement.textContent = state.bought.name + " 설치 완료. 설비 " + state.capacity + "칸.";
    render();
    confirmCard(market, id);
  }

  function approveDual(state) {
    const rewards = state.picks.filter(a => a.id !== "dual");
    const needed = state.dualDrops;
    dual.innerHTML = `<form><h2 id="dual-title">이중 승인 · 설비 한도 −2칸</h2>
      <div class="dual-rewards">${rewards.map(a=>`<div>${toolIcon(a.art)}<b>${a.name}</b><span>${a.effect}</span></div>`).join("")}</div>
      ${state.motor ? "<p>대형 모터 연결이 해제됩니다.</p>" : ""}
      ${needed ? `<p>소각할 설비 ${needed}개 선택 · 환불 없음</p><div class="dual-retire">
       ${state.owned.map(o=>`<label><input type="checkbox" value="${o.id}">${toolIcon(activeGear(state,o).id)}${o.name}${state.specialBins.includes(o.id) ? " · "+activeGear(state,o).name : ""}</label>`).join("")}</div>` : ""}
      <footer><button class="action secondary" type="button" autofocus>취소</button>
      <button class="action" type="submit" ${needed ? "disabled" : ""}>${needed ? "소각 후 " : ""}두 장 승인</button></footer></form>`;
    const form = dual.querySelector("form");
    const selected = () => [...form.querySelectorAll("input:checked")].map(input=>input.value);
    form.querySelector("button").onclick = () => dual.close();
    form.onchange = () => {
      const full = selected().length === needed;
      form.querySelector("[type=submit]").disabled = !full;
      for (const input of form.querySelectorAll("input")) input.disabled = full && !input.checked;
    };
    form.onsubmit = e => {
      e.preventDefault();
      const ids = selected();
      if (ids.length !== needed) return;
      dual.close();
      dispatch("augment", "dual", ids);
    };
    dual.showModal();
  }

  function showProcessing(id) {
    const options = run.binOptions(id);
    if (!options) return;
    const bin = options[0].item;
    const state = run.snapshot();
    const last = state.history.at(-1);
    const fromBase = last?.contributions[bin.mineral].find(s => !s.sourceId)?.supplied ?? 0;
    const previous = last ? `직전 턴 · 기본 ${fromBase}개 → 최종 ${last.bins[bin.mineral].count}개` : "";
    processing.innerHTML = `<header>${rawGem(bin.mineral)}<h2 id="process-title">${bin.name}</h2>
      <button class="action secondary" type="button" data-close>닫기 ${key("Esc")}</button></header>
      <div class="process-grid">${options.map(({item,base,active},i) =>
        `<button type="button" class="process-choice" data-setting="${i}" aria-pressed="${active}" ${active?"autofocus":""}>
          <span class="process-art">${key(i+1)}${toolIcon(item.id)}${active?'<b>✓ 적용 중</b>':""}</span>
          <strong>${i ? item.name : "기본 판매"}</strong>
          <span class="process-price">기본가 ${coinValue(base)}</span><span>${item.effect}</span>
          ${i ? linkTicket(state,item,id) : ""}
        </button>`).join("")}</div>
      <footer><b>가동 전 무료 전환</b><span>${previous}</span></footer>`;
    processing.querySelector("[data-close]").onclick = () => processing.close();
    for (const button of processing.querySelectorAll("[data-setting]")) {
      button.onclick = () => {
        const index = Number(button.dataset.setting);
        processing.close();
        if (options[index].active || !run.configureBin(id, index === 1)) return;
        const choice = options[index];
        audio.switchBin(index === 1);
        pendingInstallations.add(choice.item.id);
        render();
        revealInstallations();
        const toggle = app.querySelector(`[data-action="process"][data-id="${id}"]`);
        toggle.focus({preventScroll:true});
        if (!motionPreference.matches) toggle.animate([{backgroundColor:"#fff5a2"},{}],{duration:450});
        announcement.textContent = `${bin.name} · ${index ? choice.item.name : "기본 판매"} 적용. 기본가 ${money(choice.base)}.`;
      };
    }
    hideDetail();
    processing.showModal();
  }

  function dispatch(action, id, drops) {
    if (dual.open || processing.open || receipt.open || submission.open || contract.open) return;
    if (augmentConfirming || augmentExchange || marketExit) return;
    if (market.open && swapChoice) {
      if (action === "confirm-swap" && swapChoice.retired) purchase(swapChoice.id, swapChoice.retired);
      else if (action === "retire") {
        swapChoice.retired = id;
        refreshMarket(run.snapshot());
      } else if (action === "cancel-swap" || action === "close-shop") {
        const { id: original } = swapChoice;
        swapChoice = null;
        refreshMarket(run.snapshot());
        market.querySelector(`[data-id="${original}"]`)?.focus();
      }
      return;
    }
    if (action === "home-start" && atHome) {
      atHome = false;
      audio.beginBatch();
      render(true);
    } else if (action === "augment" && !atHome) {
      const state = run.snapshot();
      const { phase, picks } = state;
      if (id === "dual" && !drops) return approveDual(state);
      if (!run.chooseAugment(id, drops)) return;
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
    } else if (action === "odds") {
      const table = read("line-odds");
      setOddsVisible(table.hidden);
      if (!table.hidden) table.scrollIntoView({ block: "nearest" });
    } else if (action === "submit" && !market.open) {
      showSubmission(run.snapshot());
    } else if (action === "shelf" && market.open && !stockExchange) {
      const state = run.snapshot();
      const page = shelfPage + Number(id);
      if (page < 0 || page * RULES.shopSize >= state.offers.length) return;
      shelfPage = page;
      refreshMarket(state, true);
      market.querySelector(".shelf-pages button:enabled")?.focus({preventScroll:true});
      audio.paperSlide(0);
    } else if (action === "shop" && marketAvailable(run.snapshot().phase) && !market.open) {
      shelfPage = 0;
      refreshMarket(run.snapshot(), true);
      audio.beginBatch();
      market.showModal();
    } else if (action === "close-shop" && market.open) {
      closeMarket();
    } else if (action === "focus" && market.open && !stockExchange) {
      showFocus(run.snapshot());
    } else if (action === "shop-reroll" && market.open) {
      rerollMarket();
    } else if (action === "motor" && market.open && !stockExchange) {
      if (run.connectMotor(run.snapshot().motor === id ? null : id)) {
        render();
        audio.shopPurchase(0);
      }
    } else if (action === "expand" && market.open && !stockExchange && run.expandSlots()) {
      render();
      audio.shopPurchase(0);
      announcement.textContent = `설비 ${run.snapshot().capacity}칸으로 확장 완료.`;
      market.querySelector(".bay-strip").classList.add("expanded");
    } else if (action === "buy" && market.open && !stockExchange) {
      const state = run.snapshot();
      const offer = state.offers.find(o => o.id === id);
      if (!offer || offer.sold || offer.cost > state.cash) return;
      if (offer.needsSwap) {
        swapChoice = { id };
        refreshMarket(state);
      } else purchase(id);
    } else if (action === "receipt" && !market.open) {
      showReceipt(id);
    } else if (action === "process" && !market.open) {
      showProcessing(id);
    } else if (action === "start" && !market.open) {
      void startSorting();
    } else if (action === "skip") {
      skipRequested = true;
    } else if (action === "endless" && run.continueEndless()) {
      render(true);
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
    shelfPage = 0;
    const shelf = market.querySelector(".shop-options");
    const { cash, goal, stageRevenue } = run.snapshot();
    writeAmount(read("wallet"), cash);
    writeAmount(read("market-cash"), cash);
    read("cash-progress").style.width = Math.min(100, cash / goal * 100) + "%";
    read("wallet").closest(".cash-status").dataset.funded = cash>=goal;
    read("cash-label").textContent = stageRevenue>=goal && cash<goal ? "잔액 부족" : "잔액";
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

  function hideDetail() {
    const detail = read("owned-detail");
    if (detail) detail.hidden = true;
  }

  function inspectItem(event) {
    if (event.type === "pointerover" && event.pointerType !== "mouse") return;
    const item = event.target.closest(".owned-icon:enabled");
    if (!item || item.contains(event.relatedTarget)) return;
    const detail = read("owned-detail");
    const title = document.createElement("b");
    title.textContent = item.textContent.trim();
    detail.replaceChildren(item.querySelector("img").cloneNode(), title, item.getAttribute("aria-description"));
    detail.hidden = false;
    const rect = item.getBoundingClientRect();
    const centered = rect.left + (rect.width - detail.offsetWidth) / 2;
    detail.style.left = Math.max(6, Math.min(centered, document.documentElement.clientWidth - detail.offsetWidth - 6)) + "px";
    const top = rect.top - detail.offsetHeight - 8;
    detail.style.top = (top > 4 ? top : rect.bottom + 8) + "px";
  }

  for (const type of ["focusin", "pointerover", "click"]) app.addEventListener(type, inspectItem);
  app.addEventListener("pointerout", event => {
    const item = event.target.closest(".owned-icon");
    if (event.pointerType === "mouse" && item && !item.contains(event.relatedTarget)) hideDetail();
  });
  app.addEventListener("focusout", hideDetail);
  document.addEventListener("pointerdown", event => {
    if (!event.target.closest(".owned-icon")) hideDetail();
  });
  window.addEventListener("resize", hideDetail);
  window.addEventListener("scroll", hideDetail);
  app.addEventListener("click", handleAction);
  receipt.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (button?.hasAttribute("data-close")) receipt.close();
    else if (button?.dataset.page) stepReceipt(Number(button.dataset.page));
  });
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
    dispatch("close-shop");
  });
  market.addEventListener("close", () => {
    if (market.open) return;
    swapChoice = null;
    resetMarketExit();
    revealInstallations();
    app.querySelector("[data-action=shop]:enabled")?.focus({ preventScroll: true });
  });

  document.addEventListener("keydown", event => {
    if (dual.open || submission.open || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (contract.open) {
      if (/^[1-4]$/.test(event.key)) {
        event.preventDefault();
        contract.querySelectorAll("[data-vein]")[Number(event.key)-1].click();
        contract.querySelector("[data-sign]:enabled")?.focus({preventScroll:true});
      }
      return;
    }
    if (market.open && event.key.toLowerCase()==="f") {
      event.preventDefault();
      dispatch("focus");
      return;
    }
    if (receipt.open) {
      if (event.key.toLowerCase() === "r") receipt.close();
      else if (event.key==="ArrowLeft" || event.key==="ArrowRight") {
        event.preventDefault();
        stepReceipt(event.key==="ArrowLeft" ? -1 : 1);
      }
      return;
    }
    if (processing.open) {
      if (event.key === "1" || event.key === "2") {
        event.preventDefault();
        processing.querySelectorAll("[data-setting]")[Number(event.key)-1].click();
      }
      return;
    }
    if (event.key === "Escape") hideDetail();
    if (atHome) {
      if (event.code === "Space") {
        event.preventDefault();
        dispatch("home-start");
      }
      return;
    }
    const state = run.snapshot();
    if (event.key.toLowerCase() === "r" && !market.open && state.history.length && state.phase !== "sorting") {
      event.preventDefault();
      dispatch("receipt");
      return;
    }
    if (event.code === "Space" && ["complete", "failed"].includes(state.phase)) {
      event.preventDefault();
      dispatch("new-seed");
      return;
    }
    if (event.key.toLowerCase() === "s" && marketAvailable(state.phase)) {
      event.preventDefault();
      dispatch(market.open ? "close-shop" : "shop");
      return;
    }
    if (event.key.toLowerCase() === "e" && !market.open && state.early) {
      event.preventDefault();
      dispatch("submit");
      return;
    }
    if (market.open && !swapChoice && ["ArrowLeft","ArrowRight"].includes(event.key)) {
      event.preventDefault();
      dispatch("shelf", event.key==="ArrowLeft" ? "-1" : "1");
      return;
    }
    const index = ["1", "2", "3", "4", "5"].indexOf(event.key);
    if (index !== -1) {
      if (state.phase === "ready" && !market.open && MINERALS[index]) {
        const bin = MINERALS[index].id + "-bin";
        if (state.owned.some(o => o.id === bin)) {
          event.preventDefault();
          dispatch("process", bin);
        }
        return;
      }
      const selecting = selectingAugment(state.phase);
      const id = selecting ? state.picks[index]?.id : market.open ? state.offers[shelfPage * RULES.shopSize + index]?.id : null;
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
