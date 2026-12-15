// Render transparent in-game strips from patch-gg/pixelfx.
// node tools/render-fx.mjs /path/to/pixelfx
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

if (!process.argv[2]) throw new Error("Pass the path to a pixelfx checkout.");
const upstream = resolve(process.argv[2]);
const out = resolve(dirname(fileURLToPath(import.meta.url)), "../assets/fx");
const load = path => import(pathToFileURL(join(upstream, path)).href);
const { loadEffect, renderFrames } = await load("tools/lib/fxlib.mjs");
const { encodePNG } = await load("tools/lib/png.mjs");
const count = 18;
const gold = ["#75411b", "#b05d1b", "#e48d22", "#ffbc32", "#ffdf66", "#fff3a6", "#ffffff"];
const palette = ["#1d1424", "#38234e", "#553577", "#7952a3", "#ae80ce", "#d4a9f0", "#edcef7", "#fff8ed"];

mkdirSync(out, { recursive: true });
copyFileSync(join(upstream, "LICENSE"), join(out, "LICENSE.txt"));

copyFileSync(join(upstream, "NOTICE.md"), join(out, "NOTICE.md"));

async function strip(name, id, crop, span, options = {}) {
  const effect = await loadEffect(id);
  const result = renderFrames(effect, { fps: 36, bg: "none", options });
  const [left, top, width, height] = crop;
  const [start, end] = span;
  const pixels = new Uint8Array(width * count * height * 4);
  for (let i = 0; i < count; i++) {
    const time = start + (end - start) * i / (count - 1);
    const frame = result.frames[Math.min(result.n - 1, Math.round(time * result.fps))].clear;
    for (let row = 0; row < height; row++) {
      const source = ((top + row) * result.w + left) * 4;
      const destination = (row * width * count + i * width) * 4;
      pixels.set(frame.subarray(source, source + width * 4), destination);
    }
  }
  writeFileSync(join(out, name + ".png"), encodePNG(width * count, height, pixels));
}

await strip("spark", "impacts/hit-spark", [0, 0, 136, 80], [0, .49], { palette: gold });
await strip("dust", "impacts/heavy-landing", [0, 0, 176, 80], [0, 1.18], {
  palette: ["#35403f", "#677971", "#91a092", "#b0bdab", "#d2d8bf", "#f3e4be", "#fff6de"],
  stone: "#606459",
});
await strip("sunburst", "holy/sunburst", [0, 0, 128, 128], [0, 3.94]);
await strip("confetti", "ui/confetti", [0, 0, 200, 140], [0, 3.1], {
  palette: ["#e88651", "#ffb039", "#ffe073", "#58bd86", "#76d6d7", "#815899", "#cf8abc"],
});
await strip("jackpot", "explosions/firework-burst", [0, 0, 240, 248], [.54, 2.65], { palette: gold });
await strip("press-break", "nature/boulder", [91, 45, 120, 70], [.48, 1.13], {
  palette: ["#313331", "#464846", "#5f6057", "#77776a", "#929181", "#aaa796", "#c3baa3", "#e2d4bc"],
});
await strip("coin-pop", "ui/coin-collect", [20, 39, 80, 72], [.3, .82], { count: 3 });
await strip("coin-flight", "pickups/coin-spin", [16, 18, 24, 26], [0, 1.57]);
await strip("card-glint", "pickups/collect-burst", [0, 0, 112, 108], [0, .56], {
  palette: ["#252032", "#453554", "#66457a", "#8158a2", "#ae70ca", "#a556c4", "#ffe4ba", "#fff9ed"],
});
await strip("card-select", "pickups/collect-burst", [0, 0, 112, 108], [0, .9], {
  palette: ["#382019", "#56331a", "#77491c", "#ab6917", "#df8b25", "#dc831b", "#ffe197", "#fff5da"],
});
for (let streak = 2; streak <= 16; streak++) {
  await strip("combo-" + streak, "ui/combo-counter", [18, 21, 172, 60], [.065, 1.31], { count: streak, palette });
}
writeFileSync(join(out, "frames.js"), "const PIXELFX_FRAMES = " + count + ";\n");
