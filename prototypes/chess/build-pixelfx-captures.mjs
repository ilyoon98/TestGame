import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node build-pixelfx-captures.mjs <pixelfx checkout>");
  process.exit(1);
}

const library = (path) => import(pathToFileURL(resolve(source, "tools/lib", path)));
const [{ loadEffect, renderFrames }, { encodePNG }] = await Promise.all([library("fxlib.mjs"), library("png.mjs")]);

// Pivots are relative to the source effect's origin. Impact samples line up with the chess hit pose.
const profiles = [
  { id: "melee/sword-slash", pivot: [42, -26], from: .025, hit: .095, end: .64, scale: 1.12,
    options: { palette: ["#48302b", "#8c5238", "#c57a49", "#efa45d", "#ffd094", "#ffe5b3", "#fff9e9"] } },
  { id: "holy/smite", pivot: [0, 0], from: .43, hit: .56, end: 1.58, scale: .64,
    options: { palette: ["#142f55", "#1c4974", "#256596", "#398ec1", "#61b9df", "#91e6f1", "#c6f5ff", "#f3feff"], stone: "#4b6176" } },
  { id: "melee/double-slash", pivot: [35, -23], from: .05, hit: .218, end: .70, scale: 1.15,
    options: { palette: ["#42274f", "#743984", "#9b4aa6", "#cc70cc", "#ed99e8", "#ffcefb", "#fff5ff"],
      sparks: ["#fff3ff", "#ffc6ff", "#dd79db", "#a549b7"] } },
  { id: "impacts/crit-hit", pivot: [0, -26], from: 0, hit: .033, end: .82, scale: .98,
    options: { aim: .04, palette: ["#45101b", "#812b24", "#af3c23", "#e95e30", "#ff8851", "#ffad71", "#ffe1a6", "#fff4d8"] } },
  { id: "arcane/mana-burst", pivot: [0, -28], from: .11, hit: .256, end: 1.53, scale: .94 },
  { id: "impacts/parry", pivot: [0, -30], from: 0, hit: .016, end: .86, scale: 1.22 },
];

const width = 160;
const height = 144;
const columns = 18;
const strikeFrame = 3;
const stride = width * columns;
const atlas = new Uint8Array(stride * height * profiles.length * 4);
for (const [row, profile] of profiles.entries()) {
  const fx = await loadEffect(profile.id);
  const rendered = renderFrames(fx, { fps: 60, bg: "none", actor: false, options: profile.options });
  const anchorX = fx.meta.origin[0] + profile.pivot[0];
  const anchorY = fx.meta.origin[1] + profile.pivot[1];
  for (let column = 0; column < columns; column += 1) {
    // The game holds at strikeFrame. The frames after it fall away more slowly than the initial snap.
    if (column < strikeFrame && profile.from === 0) continue;
    const progress = (column - strikeFrame) / (columns - 1 - strikeFrame);
    const time = column < strikeFrame
      ? profile.from + (profile.hit - profile.from) * column / strikeFrame
      : profile.hit + (profile.end - profile.hit) * progress ** 1.35;
    const frame = rendered.frames[Math.round(time * rendered.fps)].clear;
    const fade = Math.min(1, (1 - progress) * 5);
    for (let y = 0; y < height; y += 1) {
      const sy = Math.floor((y + .5 - height / 2) / profile.scale + anchorY);
      if (sy < 0 || sy >= rendered.h) continue;
      for (let x = 0; x < width; x += 1) {
        const sx = Math.floor((x + .5 - width / 2) / profile.scale + anchorX);
        if (sx < 0 || sx >= rendered.w) continue;
        const src = (sy * rendered.w + sx) * 4;
        const dest = ((row * height + y) * stride + column * width + x) * 4;
        atlas.set(frame.subarray(src, src + 4), dest);
        atlas[dest + 3] = Math.round(frame[src + 3] * fade);
      }
    }
  }
}

writeFileSync(new URL("./moving-chess-captures.png", import.meta.url), encodePNG(stride, height * profiles.length, atlas));
