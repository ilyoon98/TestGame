"use strict";

const COMBO_NOTES = Object.freeze([0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24]);
const LANDING_ROOT = 330;
const COIN_PITCHES = Object.freeze([1720, 1960, 1470, 2220, 1830, 2120, 1580]);

class SortingAudio {
  #createContext;
  #context;
  #output;
  #noise;

  constructor(createContext) {
    this.#createContext = createContext;
  }

  beginBatch() {
    try {
      if (!this.#context || this.#context.state === "closed") {
        const context = this.#createContext();
        if (!context) return;
        const output = context.createGain();
        output.gain.value = .65;
        output.connect(context.destination);

        const noise = context.createBuffer(1, Math.ceil(context.sampleRate * .08), context.sampleRate);
        const samples = noise.getChannelData(0);
        let seed = 81;
        for (let i = 0; i < samples.length; i++) {
          seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
          samples[i] = seed / 2147483648 - 1;
        }
        this.#context = context;
        this.#output = output;
        this.#noise = noise;
      }
      if (this.#context.state !== "running") void this.#context.resume().catch(() => {});
    } catch {
      // Sound is optional when a browser cannot open an audio output.
    }
  }

  feed(index) {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    const variation = index % 4;
    this.#tone(time, "triangle", 224 + variation * 13, .053, .15, 132);

    const noise = this.#context.createBufferSource();
    noise.buffer = this.#noise;
    const contact = this.#context.createBiquadFilter();
    contact.type = "bandpass";
    contact.frequency.value = 860 + variation * 105;
    contact.Q.value = .7;
    noise.connect(contact);
    this.#play(noise, contact, time, .028, .13);
  }

  crack(index) {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    const variation = index % 3;
    this.#tone(time, "triangle", 145 + variation * 8, .08, .31, 67);

    const noise = this.#context.createBufferSource();
    noise.buffer = this.#noise;
    const grit = this.#context.createBiquadFilter();
    grit.type = "bandpass";
    grit.frequency.value = 1600 + variation * 220;
    grit.Q.value = .75;
    noise.connect(grit);
    this.#play(noise, grit, time, .065, .43);
  }

  static comboLevel(streak) {
    return Math.min(streak, COMBO_NOTES.length);
  }

  land(streak, audible) {
    if (!audible || this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    if (streak === 0) {
      this.#tone(time, "triangle", 182, .055, .105, 122);
      return;
    }

    const frequency = LANDING_ROOT * 2 ** (COMBO_NOTES[SortingAudio.comboLevel(streak) - 1] / 12);
    this.#tone(time, "sine", frequency, .13, .22);
    this.#tone(time, "sine", frequency * 2.01, .07, .06);
  }

  collectCoins(count) {
    if (this.#context?.state !== "running") return;
    const start = this.#context.currentTime + .005;
    const taps = count >= 30 ? COIN_PITCHES.length : count >= 10 ? 4 : 2;
    const grit = this.#context.createBiquadFilter();
    const noise = this.#context.createBufferSource();
    grit.type = "bandpass";
    grit.frequency.value = 3650;
    grit.Q.value = 1.2;
    noise.buffer = this.#noise;
    noise.connect(grit);
    this.#play(noise, grit, start, .024, .087);
    for (let i = 0; i < taps; i++) {
      const time = start + i * .014;
      const pitch = COIN_PITCHES[i];
      const volume = .13 / (1 + i * .36);
      this.#tone(time, "sine", pitch, .085 + (i % 3) * .014, volume);
      this.#tone(time, "sine", pitch * 1.67, .049, volume * .44);
    }
  }

  anticipate() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    this.#tone(time, "sine", 659, .12, .095);
    this.#tone(time + .085, "triangle", 988, .18, .075);
  }

  jackpot() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    [523, 659, 784, 1047, 1568].forEach((pitch, i) => {
      this.#tone(time + i * .066, "triangle", pitch, .31, .155);
      this.#tone(time + i * .066, "sine", pitch * 2, .21, .055);
    });
  }

  marketLatch() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    this.#tone(time, "triangle", 193, .085, .19, 87);
    this.#tone(time, "square", 954, .043, .055, 628);
    this.#tone(time + .065, "triangle", 677, .06, .08, 418);
  }

  switchBin(special) {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    this.#filteredNoise(time, .05, .12, 1700, 570);
    this.#tone(time, "triangle", 260, .06, .13, 86);
    this.#tone(time + .06, "triangle", special ? 740 : 493, .12, .09);
  }

  paperSlide(index) {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    const pitchOffset = index * 140;
    this.#filteredNoise(time, .073, .16, 1540 + pitchOffset, 3460 + pitchOffset, .024);
    this.#filteredNoise(time + .018, .05, .09, 3150 + pitchOffset, 1820, .014);
  }

  approvalStamp() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    this.#tone(time, "triangle", 206, .055, .24, 106);
    this.#filteredNoise(time, .028, .19, 2350, 1280);
  }

  augmentReroll() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    this.#filteredNoise(time, .078, .19, 1050, 3650, .019);
    this.#filteredNoise(time + .043, .057, .13, 2930, 1390, .012);
  }

  marketReroll() {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + .005;
    for (let i = 0; i < 4; i++) {
      const tap = time + i * .031;
      this.#filteredNoise(tap, .055, .13, 1080 + i * 220, 2770 + i * 160, .012);
      this.#tone(tap, "triangle", 187 + i * 22, .041, .065, 112);
    }
  }

  shopPurchase(delay) {
    if (this.#context?.state !== "running") return;
    const time = this.#context.currentTime + delay + .005;
    this.#tone(time, "triangle", 174, .06, .21, 82);
    this.#filteredNoise(time, .026, .15, 2360, 1280);
    this.#tone(time + .023, "sine", 1380, .082, .15, 1100);
    this.#tone(time + .042, "sine", 1810, .069, .095, 1490);
  }

  #filteredNoise(time, length, volume, pitch, endPitch, attack = .003) {
    const noise = this.#context.createBufferSource();
    noise.buffer = this.#noise;
    const filter = this.#context.createBiquadFilter();
    filter.type = "bandpass";
    filter.Q.value = .82;
    filter.frequency.setValueAtTime(pitch, time);
    filter.frequency.exponentialRampToValueAtTime(endPitch, time + length);
    noise.connect(filter);
    this.#play(noise, filter, time, length, volume, attack);
  }

  #tone(time, type, pitch, length, volume, endPitch = pitch) {
    const oscillator = this.#context.createOscillator();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(pitch, time);
    oscillator.frequency.exponentialRampToValueAtTime(endPitch, time + length);
    this.#play(oscillator, oscillator, time, length, volume);
  }

  #play(source, signal, time, length, volume, attack = .003) {
    const envelope = this.#context.createGain();
    envelope.gain.setValueAtTime(.0001, time);
    envelope.gain.linearRampToValueAtTime(volume, time + attack);
    envelope.gain.exponentialRampToValueAtTime(volume * .22, time + length * .42);
    envelope.gain.exponentialRampToValueAtTime(.0001, time + length);
    signal.connect(envelope);
    envelope.connect(this.#output);
    source.onended = () => {
      source.disconnect();
      if (source !== signal) signal.disconnect();
      envelope.disconnect();
    };
    source.start(time);
    source.stop(time + length);
  }
}
