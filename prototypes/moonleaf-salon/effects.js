"use strict";

const speechInterval = 24;
const sheetImages = new Map();

// Pixelfx atlases are exported at 24 FPS. Flame crops keep the illustrated props in place.
const coinSheet = { file: "coin-collect", w: 176, h: 116, columns: 7, frames: 60 };
const flameSheets = {
  cedar: { file: "candle", w: 56, h: 76, columns: 12, frames: 96, crop: [8, 14, 40, 32], loop: true },
  citrus: { file: "torch", w: 72, h: 120, columns: 9, frames: 48, crop: [8, 20, 56, 58], loop: true },
  lavender: { file: "spirit-flame", w: 80, h: 124, columns: 11, frames: 72, crop: [12, 26, 56, 70], loop: true },
};

function loadSheet(file) {
  if (!sheetImages.has(file)) {
    const image = new Image();
    image.src = `assets/fx-${file}.png`;
    sheetImages.set(file, image);
  }
  return sheetImages.get(file);
}

class AtlasPlayer {
  #canvas;
  #context;
  #request = 0;
  #version = 0;

  constructor(canvas) {
    this.#canvas = canvas;
    this.#context = canvas.getContext("2d");
  }

  stop() {
    this.#version += 1;
    cancelAnimationFrame(this.#request);
    this.#canvas.hidden = true;
  }

  async play(sheet, onFrame = () => {}) {
    this.stop();
    const version = this.#version;
    const image = loadSheet(sheet.file);
    try {
      await image.decode();
    } catch {
      if (this.#version === version) onFrame(sheet.frames - 1);
      return;
    }
    if (this.#version !== version) return;

    const [x, y, width, height] = sheet.crop ?? [0, 0, sheet.w, sheet.h];
    this.#canvas.width = width;
    this.#canvas.height = height;
    this.#canvas.dataset.effect = sheet.file;
    this.#canvas.hidden = false;
    const draw = (frame) => {
      this.#context.clearRect(0, 0, width, height);
      const left = (frame % sheet.columns) * sheet.w + x;
      const top = Math.floor(frame / sheet.columns) * sheet.h + y;
      this.#context.drawImage(image, left, top, width, height, 0, 0, width, height);
      onFrame(frame);
    };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      if (sheet.loop) draw(0);
      else {
        onFrame(sheet.frames - 1);
        this.stop();
      }
      return;
    }

    const start = performance.now();
    let previous = -1;
    const tick = (now) => {
      if (this.#version !== version) return;
      const frame = Math.floor((now - start) * 24 / 1000);
      if (frame >= sheet.frames && !sheet.loop) {
        onFrame(sheet.frames - 1);
        this.stop();
        return;
      }
      if (frame !== previous) {
        previous = frame;
        draw(frame % sheet.frames);
      }
      this.#request = requestAnimationFrame(tick);
    };
    this.#request = requestAnimationFrame(tick);
  }
}

class SpeechBubble {
  #bubble = document.querySelector("#speech");
  #name = document.querySelector("#speech-speaker");
  #full = document.querySelector("#speech-full");
  #typed = document.querySelector("#speech-typed");
  #skip = document.querySelector("#speech-skip");
  #timer = 0;
  #line = "";
  #speaker = "";

  constructor() {
    this.#skip.addEventListener("click", () => this.#reveal());
  }

  show(speaker, line) {
    if (speaker === this.#speaker && line === this.#line && !this.#bubble.hidden) return;
    clearInterval(this.#timer);
    this.#speaker = speaker;
    this.#line = line;
    this.#name.textContent = speaker;
    this.#full.textContent = line;
    this.#bubble.hidden = false;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) {
      this.#reveal();
      return;
    }
    const characters = typeof Intl.Segmenter === "function"
      ? Array.from(new Intl.Segmenter("ko").segment(line), ({ segment }) => segment)
      : Array.from(line);
    let index = 1;
    this.#typed.textContent = characters[0];
    this.#skip.hidden = false;
    this.#timer = setInterval(() => {
      if (index >= characters.length) this.#reveal();
      else this.#typed.textContent += characters[index++];
    }, speechInterval);
  }

  hide() {
    clearInterval(this.#timer);
    this.#bubble.hidden = true;
  }

  #reveal() {
    clearInterval(this.#timer);
    this.#typed.textContent = this.#line;
    this.#skip.hidden = true;
  }
}
