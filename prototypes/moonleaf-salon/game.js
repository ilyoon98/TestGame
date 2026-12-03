"use strict";

const BASIC_PAYMENT = 24;
const PAIR_BONUS = 6;

class Visit {
  #phase = "consult";
  #guest;
  #order;
  #available;
  #plan = [];
  #index = 0;
  #completedActions = new Set();
  #scent = "";

  constructor(guest, order, available) {
    this.#guest = guest;
    this.#order = order;
    this.#available = available;
  }

  get phase() { return this.#phase; }
  get guest() { return this.#guest; }
  get request() { return this.#order.text; }
  get plan() { return [...this.#plan]; }
  get index() { return this.#index; }
  get current() { return this.#plan[this.#index]; }
  get scent() { return this.#scent; }
  get progress() { return this.#completedActions.size; }
  get service() {
    const service = services[this.current];
    const custom = this.#guest.mod?.courses[this.current]?.controls;
    return custom ? { ...service, ...custom } : service;
  }
  get finished() { return this.progress === this.service?.count; }
  get reply() { return this.service.needsScent ? scents[this.scent].reply : this.service.reply; }
  get route() { return this.service.routes[this.progress]; }
  get stroke() {
    const strokes = this.service.strokes;
    return strokes[this.progress % strokes.length];
  }

  changeGuest(guest) {
    if (this.#phase === "consult" || this.#phase === "plan") this.#guest = guest;
  }

  startPlanning() {
    if (this.#phase === "consult") this.#phase = "plan";
  }

  toggle(id) {
    if (this.#phase !== "plan" || !this.#available.includes(id)) return;
    if (this.#plan.includes(id)) {
      this.#plan = this.#plan.filter((item) => item !== id);
    } else if (this.#plan.length < 2) {
      this.#plan.push(id);
    }
  }

  startCare() {
    if (this.#phase === "plan" && this.#plan.length === 2) this.#phase = "care";
  }

  selectScent(id) {
    if (this.#phase === "care" && this.service.needsScent && this.progress === 0 && Object.hasOwn(scents, id)) {
      this.#scent = id;
    }
  }

  hasCompleted(action) {
    return this.#completedActions.has(action);
  }

  complete(action) {
    if (this.#phase !== "care" || this.finished) return;
    if (this.service.needsScent && !this.#scent) return;
    const { count, input } = this.service;
    const step = input === "stroke" ? this.progress : action;
    if (input === "route" && step !== this.progress) return;
    if (Number.isInteger(step) && step >= 0 && step < count) this.#completedActions.add(step);
  }

  advance() {
    if (this.#phase !== "care" || !this.finished) return;
    if (this.#index === this.#plan.length - 1) {
      this.#phase = "result";
    } else {
      this.#index += 1;
      this.#completedActions.clear();
    }
  }

  get result() {
    const { plan, scent, review } = this.#order;
    const missing = plan.find((id) => !this.#plan.includes(id));
    const inOrder = plan.every((id, index) => this.#plan[index] === id);
    if (inOrder && (!scent || this.#scent === scent)) {
      return {
        title: "코스 궁합 · 찰떡",
        detail: "손님이 부탁한 두 관리를 순서와 취향에 맞춰 진행했어요.",
        reply: review,
        rating: 5, expression: "delighted",
        bonus: PAIR_BONUS,
      };
    }
    if (!missing) {
      const preference = !inOrder ? services[plan[0]].title : scents[scent].label;
      return {
        title: "코스 궁합 · 잘 어울려요",
        detail: !inOrder ? `손님이 먼저 부탁한 관리는 ‘${preference}’였어요.` : `손님이 부탁한 향은 ‘${preference}’였어요.`,
        reply: !inOrder ? `개운해요. 다음엔 ‘${preference}’부터 부탁할게요.` : `편안했어요. 다음엔 ${preference} 향을 맡아보고 싶어요.`,
        rating: 4, expression: "calm",
        bonus: 0,
      };
    }
    const missed = services[missing].title;
    return {
      title: "코스 궁합 · 조금 아쉬워요",
      detail: `손님이 부탁한 ‘${missed}’도 챙기면 더 잘 맞아요.`,
      reply: `관리는 고마워요. 다음에 오면 ‘${missed}’도 부탁할게요.`,
      rating: 3, expression: "thoughtful",
      bonus: 0,
    };
  }

  pay() {
    if (this.#phase !== "result") return 0;
    this.#phase = "paid";
    return BASIC_PAYMENT + this.result.bonus;
  }
}

function seededRandom(seed) {
  let state = seed >>> 0 || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 0x100000000;
  };
}

class SalonDay {
  #random;
  #day = 1;
  #guestNumber = 1;
  #balance = 0;
  #openingBalance = 0;
  #closed = false;
  #visit;
  #previousOrder;
  #modGuests = [];
  #pendingGuest = "";

  constructor(random) {
    this.#random = random;
    this.#openVisit();
  }

  get day() { return this.#day; }
  get guestNumber() { return this.#guestNumber; }
  get guestTotal() { return this.#day; }
  get balance() { return this.#balance; }
  get earnings() { return this.#balance - this.#openingBalance; }
  get isLastGuest() { return this.#guestNumber === this.guestTotal; }
  get closed() { return this.#closed; }
  get visit() { return this.#visit; }
  get serviceIds() { return Object.keys(services).filter((id) => services[id].day <= this.#day); }

  configureMods(mods, selected = "") {
    this.#modGuests = mods;
    this.#pendingGuest = selected || this.#pendingGuest;
    if (!this.#closed && ["consult", "plan"].includes(this.#visit.phase)) {
      const roster = this.#roster();
      const guest = roster.find(({ id }) => id === this.#pendingGuest)
        ?? roster.find(({ id }) => id === this.#visit.guest.id) ?? roster[0];
      this.#visit.changeGuest(guest);
      this.#pendingGuest = "";
    }
  }

  pay() {
    if (this.#closed) return 0;
    const amount = this.#visit.pay();
    this.#balance += amount;
    return amount;
  }

  finishVisit() {
    if (this.#closed || this.#visit.phase !== "paid") return;
    if (this.isLastGuest) {
      this.#closed = true;
    } else {
      this.#guestNumber += 1;
      this.#openVisit();
    }
  }

  startNextDay() {
    if (!this.#closed) return;
    this.#day += 1;
    this.#guestNumber = 1;
    this.#openingBalance = this.#balance;
    this.#closed = false;
    this.#openVisit();
  }

  #openVisit() {
    const open = this.serviceIds;
    const roster = this.#roster();
    const guest = roster.find(({ id }) => id === this.#pendingGuest)
      ?? roster[(this.#day + this.#guestNumber - 2) % roster.length];
    this.#pendingGuest = "";
    const eligible = orders.filter((order) => order !== this.#previousOrder && order.plan.every((id) => open.includes(id)));
    const introducing = this.#guestNumber === 1 && this.#day > 1
      ? eligible.filter((order) => order.plan.some((id) => services[id].day === this.#day))
      : [];
    const pool = introducing.length ? introducing : eligible;
    const order = pool[Math.floor(this.#random() * pool.length)];
    this.#visit = new Visit(guest, order, open);
    this.#previousOrder = order;
  }

  #roster() {
    const roster = new Map(guests.filter((guest) => guest.day <= this.#day).map((guest) => [guest.id, guest]));
    for (const mod of this.#modGuests) {
      const original = guests.find(({ id }) => id === mod.guest.id);
      if (original && original.day > this.#day && !mod.guest.name) continue;
      roster.set(mod.guest.id, { ...original, ...mod.guest, mod: mod.art });
    }
    return [...roster.values()];
  }
}
