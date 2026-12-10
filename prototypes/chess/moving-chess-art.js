const MovingChessArt = (() => {
  const { art, key, materials } = MovingChessArtData;
  const direction = key.map((component) => component / Math.hypot(...key));
  const sprites = new Map();

  const pieces = {
    w: {
      ink: [0x241c19, 0x49312a, 0x6a4934, 0x9a6c42, 0xbd9051],
      body: [0x634037, 0x947052, 0xbf9d6e, 0xe4ca98, 0xfff1cb],
      trim: [0x54402b, 0x88613a, 0xc1914b, 0xeece79, 0xffedaf],
      inlay: [0x452825, 0x834838, 0xb9664e, 0xf29569, 0xffdab0],
    },
    b: {
      ink: [0x101821, 0x1c303d, 0x2b4654, 0x3c6a71, 0x6f9e9d],
      body: [0x152631, 0x234955, 0x3e6e76, 0x66a2a1, 0xa7e1ce],
      trim: [0x183c41, 0x22645e, 0x369483, 0x6ad5b8, 0xbcf7db],
      inlay: [0x17423f, 0x22796b, 0x4cbca2, 0x8df2cd, 0xe1ffed],
    },
  };

  const tiles = {
    "board-light": [[0x9a8057, 0xa88d65, 0xb9a27b, 0xc5b18d, 0xd5c09b], [0x6e533b, 0x937754, 0xb19c75]],
    "board-dark": [[0x405766, 0x46616c, 0x506d77, 0x567780, 0x64878e], [0x253c49, 0x38525e, 0x516d74]],
    "opening-light": [[0x6e9c90, 0x7da99c, 0x8fb6a8, 0x9fc8b5, 0xb3d5c4], [0x40685f, 0x5d8a7f, 0x81ad97]],
    "opening-dark": [[0x28514e, 0x2e5d57, 0x386b62, 0x42766b, 0x52877a], [0x1b3839, 0x26514e, 0x36695f]],
    "middle-light": [[0xb77b57, 0xc58a62, 0xd0996d, 0xd8ab7d, 0xe6bc91], [0x7f4e3e, 0xa7714f, 0xbf885d]],
    "middle-dark": [[0x704542, 0x7a4d47, 0x885a4b, 0x976551, 0xa6735b], [0x4c3236, 0x63413e, 0x7d5146]],
    "end-light": [[0x9a8ba9, 0xa698b6, 0xb9a9c7, 0xc7b6d3, 0xd7c6df], [0x695b81, 0x847199, 0xa493b1]],
    "end-dark": [[0x53496d, 0x615377, 0x6c6084, 0x78688d, 0x8b7c9c], [0x383753, 0x4a4163, 0x615376]],
    panel: [[0x15242c, 0x17272f, 0x192a32, 0x1b2d34, 0x1e3138], [0x17252d, 0x192a32, 0x1a3036]],
  };

  const scenery = {
    map: {
      recess: [0x122129, 0x162831, 0x1a2c36, 0x1e333d, 0x223944],
      stone: [0x203741, 0x37535c, 0x486773],
      iron: [0x0f1e25, 0x1d343f, 0x284753, 0x3a5b63],
    },
    hall: {
      stone: [0x17232b, 0x24353c, 0x34474b, 0x4b5b56, 0x6d6e56],
      recess: [0x0b141b, 0x111f28, 0x192b33, 0x233940, 0x3a4b4c],
      floor: [0x171e27, 0x24343a, 0x3d4c4f, 0x56605d, 0x746f59],
      iron: [0x111a22, 0x1f303a, 0x34474f, 0x536164, 0x9d9471],
      light: [0xb87743, 0xce9454, 0xe3af62, 0xffd48a, 0xffe8b5],
    },
  };

  function decode({ w, h, runs }) {
    const source = atob(runs);
    const pixels = new Uint8Array(w * h * 4);
    let cursor = 0;
    for (let i = 0; i < source.length; i += 5) {
      const count = source.charCodeAt(i);
      const sample = [1, 2, 3, 4].map((offset) => source.charCodeAt(i + offset));
      for (let n = 0; n < count; n += 1, cursor += 4) pixels.set(sample, cursor);
    }
    return pixels;
  }

  function render(model, ramps, { lamps = [], outline, fill = .31 } = {}) {
    const { w, h } = art[model];
    const pixels = decode(art[model]);
    const palette = Object.fromEntries(Object.entries(ramps).map(([material, colors]) => [materials[material], colors]));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const context = canvas.getContext("2d");
    const frame = context.createImageData(w, h);
    const channel = (color, shift) => (color >> shift) & 255;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        const i = (y * w + x) * 4;
        const tag = pixels[i];
        if (!tag) {
          const edge = outline && ((x > 0 && pixels[i - 4]) || (x + 1 < w && pixels[i + 4]) ||
            (y > 0 && pixels[i - w * 4]) || (y + 1 < h && pixels[i + w * 4]));
          if (edge) frame.data.set([channel(outline, 16), channel(outline, 8), channel(outline, 0), 255], i);
          continue;
        }
        const colors = palette[tag >> 4];
        const packedNormal = pixels[i + 1];
        const nx = ((packedNormal >> 4) - 7) / 7;
        const ny = ((packedNormal & 15) - 7) / 7;
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
        const depth = (pixels[i + 2] >> 4) / 15;
        const emission = (pixels[i + 2] & 15) / 15;
        const pattern = (tag & 15) - 3;
        let light = fill + Math.max(0, nx * direction[0] + ny * direction[1] + nz * direction[2]) * .62;
        light += pattern * .073 + emission * .9 - pixels[i + 3] / 255 * .22 - depth * .08;

        let reflection = 0;
        let reflectedColor = 0;
        for (const lamp of lamps) {
          const dx = lamp.x - x;
          const dy = lamp.y - y;
          const distance = Math.hypot(dx, dy, lamp.height);
          const face = Math.max(0, (nx * dx + ny * dy + nz * lamp.height) / distance);
          const amount = Math.max(0, 1 - distance / lamp.radius) * face * lamp.power;
          light += amount;
          if (amount > reflection) {
            reflection = amount;
            reflectedColor = lamp.color;
          }
        }

        const levels = colors.length - 1;
        const color = colors[Math.min(levels, Math.max(0, Math.round(light * levels)))];
        const tint = Math.min(.58, Math.round(reflection * 4) * .14);
        for (const [offset, shift] of [[0, 16], [1, 8], [2, 0]]) {
          frame.data[i + offset] = channel(color, shift) * (1 - tint) + channel(reflectedColor, shift) * tint;
        }
        frame.data[i + 3] = 255;
      }
    }
    context.putImageData(frame, 0, 0);
    return `url("${canvas.toDataURL()}")`;
  }

  function piece(side, type, strike, fromLeft = true) {
    const id = `${side}:${type}:${strike ?? ""}:${fromLeft}`;
    if (!sprites.has(id)) {
      const lamps = strike ? [{
        x: fromLeft ? 1 : 19, y: 9, height: 12, radius: 42, power: 1.2, color: Number.parseInt(strike.slice(1), 16),
      }] : [];
      sprites.set(id, render(type, pieces[side], { outline: side === "w" ? 0x302225 : 0x112027, lamps }));
    }
    return sprites.get(id);
  }

  function install(style) {
    for (const [id, [tile, tileEdge]] of Object.entries(tiles)) {
      style.setProperty(`--art-${id}`, render("tile", { tile, tileEdge }));
    }
    style.setProperty("--art-map", render("map", scenery.map, { fill: .27 }));
    const lamps = [56, 248].map((x) => ({ x, y: 51, height: 12, radius: 71, power: 1.15, color: 0xdeab68 }));
    style.setProperty("--art-hall", render("hall", scenery.hall, { lamps, fill: .24 }));
  }

  return { piece, install };
})();
