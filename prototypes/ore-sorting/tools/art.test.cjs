"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { createHash } = require("node:crypto");
const { AUGMENTS, EQUIPMENT, PROCESSES, MINERALS, SLOT_KIT } = require("../catalog");

const assets = join(__dirname, "..", "assets");

function inspectSprite(path, width, height) {
  const png = readFileSync(join(assets, path + ".png"));
  assert.equal(png.subarray(0, 8).toString("hex"), "89504e470d0a1a0a", path);
  assert.equal(png.readUInt32BE(16), width, path);
  assert.equal(png.readUInt32BE(20), height, path);
  return createHash("sha256").update(png).digest("hex");
}

test("모든 증강과 설비에 서로 다른 전용 그림이 있다", () => {
  const ids = [...AUGMENTS, ...EQUIPMENT, ...Object.values(PROCESSES), SLOT_KIT].map(item => item.art ?? item.id);
  const hashes = ids.map(id => inspectSprite("pixel/" + id, 96, 64));
  assert.equal(new Set(hashes).size, ids.length);
});

test("광물별 분류통의 다섯 상태는 같은 크기이고 각기 다르다", () => {
  for (const mineral of MINERALS) {
    const states = Array.from({ length: 5 }, (_, n) =>
      inspectSprite("pixel/bins/" + mineral.id + "-" + n, 72, 54));
    assert.equal(new Set(states).size, states.length, mineral.name);
  }
});

test("기계 부품, 상점, 종료 화면의 기준 크기가 맞다", () => {
  for (const [id, w, h] of [
    ["hopper", 72, 70], ["crusher", 96, 124], ["piston", 65, 42], ["roller", 32, 32],
    ["flywheel", 48, 48], ["shop", 48, 40], ["trophy", 128, 92], ["breakdown", 128, 92],
    ["enamel", 160, 112],
  ]) inspectSprite("pixel/" + id, w, h);
});

test("표시할 이펙트마다 프레임 수와 화면 비율이 맞다", () => {
  const script = readFileSync(join(assets, "fx", "frames.js"), "utf8");
  const frames = Number(script.match(/PIXELFX_FRAMES\s*=\s*(\d+)/)?.[1]);
  assert.ok(frames > 1);
  for (const [id, w, h] of [
    ["press-break", 120, 70], ["spark", 136, 80], ["dust", 176, 80],
    ["coin-pop", 80, 72], ["coin-flight", 24, 26], ["jackpot", 240, 248],
    ["card-glint", 112, 108], ["card-select", 112, 108],
    ["confetti", 200, 140], ["sunburst", 128, 128],
  ]) inspectSprite("fx/" + id, w * frames, h);
});
