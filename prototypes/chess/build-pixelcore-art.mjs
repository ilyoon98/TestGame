import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const skill = process.argv[2];
if (!skill) {
  console.error("Usage: node build-pixelcore-art.mjs <pixelcore skill directory>");
  process.exit(1);
}

const engine = (file) => import(pathToFileURL(resolve(skill, "assets/engine", file)).href);
const [{ PixelBuf, OCC_CAST }, shape, form, { paintSurface }, { patternOf }, { bakeOcclusion }, { keyLight }] = await Promise.all([
  engine("gfx/pixelbuf.js"), engine("paint/form-shape.js"), engine("paint/form-frame.js"), engine("paint/form-surface.js"),
  engine("paint/form-material.js"), engine("paint/rimbake.js"), engine("gfx/lightenv.js"),
]);
const { shapeRect: rect, shapeEllipse: ellipse, shapePoly: poly, shapeOp } = shape;
const { formBevel: bevel, formRound: round, formPlane: plane, formRidged: ridged } = form;

// Unlit material indices survive the Pixelcore bake. Display palettes are chosen by the game.
const MAT = { ink: 1, body: 2, trim: 3, inlay: 4, tile: 5, tileEdge: 6, stone: 7, recess: 8, floor: 9, iron: 10, light: 11 };
const ramp = (id) => Array.from({ length: 5 }, (_, tier) => ((id << 4) + tier + 1) << 16);

function paint(buffer, mask, surface, id, z, { pattern, body = 2, emission = 0, cast = 0 } = {}) {
  paintSurface(buffer, mask, surface, { ramp: ramp(id), pattern, body, emis: emission, occ: cast }, { z });
}

function edge(buffer, mask, width, id, z, body) {
  paint(buffer, mask, bevel(mask, { width }), id, z, { body, cast: OCC_CAST });
}

const union = (...parts) => parts.reduce((left, right) => shapeOp(left, right, "or"));

function carvePiece(type) {
  const buffer = new PixelBuf(20, 20);
  const pedestal = poly([[4, 18], [6, 16], [8, 15], [12, 15], [14, 16], [16, 18], [15, 19], [5, 19]]);
  const foot = poly([[6, 17], [14, 17], [16, 18], [15, 19], [5, 19], [4, 18]]);
  const stem = poly([[7, 7], [13, 7], [12, 11], [12, 14], [14, 17], [6, 17], [8, 14], [8, 11]]);
  const neck = poly([[6, 9], [14, 9], [13, 11], [7, 11]]);
  edge(buffer, pedestal, 1, MAT.ink, .54);
  paint(buffer, stem, round({ of: "cylinder", box: [6, 7, 8, 10], depth: 3, frontal: .9 }), MAT.body, .49, { cast: OCC_CAST });
  edge(buffer, foot, 1, MAT.trim, .43, 1);

  if (type !== "n" && type !== "r") edge(buffer, neck, 1, MAT.trim, .44);
  if (type === "p") {
    const head = ellipse(10, 6.7, 3.1, 3.2);
    paint(buffer, head, round({ of: "sphere", box: [6.9, 3.5, 6.2, 6.4], depth: 4, frontal: .86 }), MAT.body, .41, { cast: OCC_CAST });
  }
  if (type === "r") {
    const wall = poly([[5, 3], [7, 3], [7, 5], [9, 5], [9, 3], [11, 3], [11, 5], [13, 5], [13, 3], [15, 3],
      [15, 8], [13, 9], [13, 15], [14, 16], [6, 16], [7, 15], [7, 9], [5, 8]]);
    edge(buffer, wall, 1.5, MAT.body, .44);
    edge(buffer, rect(5, 8, 10, 1), 1, MAT.trim, .38);
    paint(buffer, rect(9, 11, 2, 4), plane({ pitch: -35, yaw: 25 }), MAT.ink, .33, { body: 1 });
  }
  if (type === "b") {
    const mitre = poly([[10, 1], [14, 5], [14, 7], [12, 10], [8, 10], [6, 7], [6, 5]]);
    const slit = poly([[12, 3], [14, 4], [10, 7], [9, 6]]);
    const head = shapeOp(mitre, slit, "sub");
    edge(buffer, head, 1.5, MAT.body, .39);
    edge(buffer, ellipse(10, 1.8, 1.25, 1.2), 1, MAT.trim, .35);
  }
  if (type === "n") {
    const head = poly([[11, 2], [14, 1], [13, 5], [15, 7], [15, 10], [14, 13], [15, 16], [6, 16], [8, 12], [7, 10],
      [4, 11], [3, 9], [5, 7], [8, 6], [9, 3], [10, 5]]);
    edge(buffer, head, 1.5, MAT.body, .43);
    const mane = poly([[11, 2], [14, 1], [13, 5], [15, 7], [15, 10], [14, 13], [15, 16], [13, 16], [12, 13], [13, 9], [12, 6]]);
    edge(buffer, mane, 1, MAT.trim, .38, 1);
    paint(buffer, rect(8, 7, 2, 1), plane({ pitch: 45, yaw: -35 }), MAT.inlay, .33, { body: 3 });
    paint(buffer, rect(4, 9, 2, 1), plane({ pitch: -30 }), MAT.ink, .34, { body: 2 });
  }
  if (type === "q") {
    const crown = poly([[4, 3], [7, 6], [7, 3], [9, 5], [10, 1], [11, 5], [13, 3], [13, 6], [16, 3],
      [15, 7], [13, 10], [7, 10], [5, 7]]);
    edge(buffer, crown, 1.5, MAT.body, .42);
    edge(buffer, poly([[6, 8], [14, 8], [13, 10], [7, 10]]), 1, MAT.trim, .36);
    edge(buffer, poly([[10, 4], [11.5, 7], [10, 9], [8.5, 7]]), 1, MAT.inlay, .32, 3);
  }
  if (type === "k") {
    const dome = poly([[7, 5], [13, 5], [15, 7], [14, 9], [12, 10], [8, 10], [6, 9], [5, 7]]);
    edge(buffer, dome, 1.5, MAT.body, .42);
    edge(buffer, union(rect(9, 1, 2, 7), rect(7, 3, 6, 2)), 1, MAT.trim, .36, 3);
    edge(buffer, poly([[7, 9], [10, 8], [13, 9], [12, 11], [8, 11]]), 1, MAT.trim, .37, 2);
  }
  return buffer;
}

function carveTile() {
  const buffer = new PixelBuf(16, 16);
  const slab = poly([[0, 1], [1, 0], [15, 0], [16, 1], [16, 15], [15, 16], [1, 16], [0, 15]]);
  edge(buffer, slab, 2, MAT.tileEdge, .58, 2);
  const face = rect(1, 1, 14, 13);
  paint(buffer, face, ridged(plane({ pitch: 31, yaw: -12 }), { along: "v", period: 7, profile: "vee" }),
    MAT.tile, .48, { pattern: patternOf("tiles", { cell: [8, 7], seed: 21 }), body: 2 });
  edge(buffer, poly([[2, 2], [6, 2], [5, 3], [2, 3]]), 1, MAT.tile, .42, 3);
  edge(buffer, rect(11, 10, 3, 1), 1, MAT.tile, .42, 1);
  return buffer;
}

function carveMap() {
  const buffer = new PixelBuf(192, 128);
  const ground = rect(0, 0, 192, 128);
  paint(buffer, ground, plane({ pitch: 48, yaw: -7 }), MAT.recess, .84,
    { pattern: patternOf("panels", { cell: [32, 32], seed: 531 }), body: 1 });
  for (const [x, y] of [[6, 8], [90, 100], [165, 14], [135, 62], [37, 49]]) {
    const rail = poly([[x, y], [x + 18, y], [x + 21, y + 3], [x + 21, y + 7], [x + 19, y + 9], [x + 18, y + 3], [x, y + 3]]);
    edge(buffer, rail, 2, MAT.iron, .73, 0);
    edge(buffer, rect(x + 9, y + 3, 3, 2), 1, MAT.stone, .69, 0);
  }
  return buffer;
}

function carveHall() {
  const buffer = new PixelBuf(304, 120);
  const wall = rect(0, 0, 304, 120);
  paint(buffer, wall, ridged(plane({ pitch: 13, yaw: -17 }), { along: "v", period: 9, profile: "vee" }),
    MAT.stone, .82, { pattern: patternOf("courses", { cell: [24, 9], seed: 41 }), body: 1 });
  for (const [x, width] of [[19, 60], [104, 96], [225, 60]]) {
    const arch = (inset) => poly([[x + inset, 94], [x + inset, 36], [x + 13 + inset, 19 + inset],
      [x + width - 13 - inset, 19 + inset], [x + width - inset, 36], [x + width - inset, 94]]);
    edge(buffer, arch(0), 4, MAT.iron, .72, 2);
    paint(buffer, arch(5), plane({ pitch: -19, yaw: 5 }), MAT.recess, .68,
      { pattern: patternOf("courses", { cell: [19, 7], seed: x }), body: 1 });
    edge(buffer, rect(x + 10, 87, width - 20, 3), 2, MAT.stone, .61, 1);
  }
  for (const x of [8, 82, 209, 285]) {
    paint(buffer, rect(x, 0, 11, 98), round({ of: "cylinder", box: [x, 0, 11, 98], depth: 5, frontal: .9 }), MAT.iron, .58,
      { pattern: patternOf("courses", { cell: [11, 10], seed: x }), cast: OCC_CAST });
    edge(buffer, rect(x - 2, 6, 15, 4), 2, MAT.iron, .52, 3);
    edge(buffer, rect(x - 3, 91, 17, 7), 2, MAT.iron, .52, 2);
  }
  const floor = poly([[0, 91], [304, 91], [304, 120], [0, 120]]);
  paint(buffer, floor, plane({ origin: [152, 119], pitch: 54, horizon: 63, depth: 4 }), MAT.floor, .51,
    { pattern: patternOf("tiles", { cell: [23, 11], seed: 37 }), body: 1 });
  for (const x of [56, 248]) {
    const lamp = poly([[x - 5, 44], [x + 5, 44], [x + 4, 57], [x, 64], [x - 4, 57]]);
    edge(buffer, lamp, 2, MAT.iron, .5, 3);
    paint(buffer, rect(x - 2, 47, 4, 9), plane({ pitch: 17, yaw: 10 }), MAT.light, .45, { emission: 120, body: 3 });
    edge(buffer, rect(x - 6, 57, 12, 2), 1, MAT.iron, .38);
  }
  bakeOcclusion(buffer, { radius: 4, floor: .58 });
  return buffer;
}

function pack(buffer) {
  const bytes = [];
  let previous = -1;
  let length = 0;
  const write = () => { if (length) bytes.push(length, previous >>> 24, (previous >>> 16) & 255, (previous >>> 8) & 255, previous & 255); };
  const normal = (byte) => Math.max(0, Math.min(14, Math.round((byte - 128) / 18) + 7));
  for (let i = 0; i < buffer.w * buffer.h; i += 1) {
    const p = i * 4;
    const z = buffer.aux[p];
    const normalByte = (normal(buffer.aux[p + 2]) << 4) | normal(buffer.aux[p + 3]);
    const depthAndEmit = (z & 240) | (buffer.aux[p + 1] >> 4);
    const occlusion = buffer.mat?.[i * 2 + 1] ?? 0;
    const next = z ? ((buffer.albedo[p] << 24) | (normalByte << 16) | (depthAndEmit << 8) | occlusion) >>> 0 : 0;
    if (next !== previous || length === 255) {
      write();
      length = 0;
      previous = next;
    }
    length += 1;
  }
  write();
  return { w: buffer.w, h: buffer.h, runs: Buffer.from(bytes).toString("base64") };
}

const art = Object.fromEntries("pnbrqk".split("").map((type) => [type, pack(carvePiece(type))]));
Object.assign(art, { tile: pack(carveTile()), map: pack(carveMap()), hall: pack(carveHall()) });
const key = keyLight({ azimuth: 132, elevation: 48, intensity: 1.05 }).sun;
const document = { materials: MAT, key: [-key.dir[0], -key.dir[1], key.face], art };
writeFileSync(new URL("./moving-chess-art-data.js", import.meta.url),
  `// Generated by build-pixelcore-art.mjs with Pixelcore shape, form and material buffers.\nconst MovingChessArtData = ${JSON.stringify(document, null, 2)};\n`);
