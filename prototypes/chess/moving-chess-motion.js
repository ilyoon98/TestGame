const MovingChessMotion = (() => {
  "use strict";

  const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
  const SHIFT_MS = 290;
  const HIT_STOP_MS = 100;
  const CUT_IN_MS = 940;
  const BISHOP_CUT_IN_MS = 1720;
  const IMPACT_TIMES = { p: 345, n: 415, b: 315, r: 305, q: 420, k: 385 };
  const SHAKE_WEIGHTS = { p: 4, n: 10, b: 5, r: 11, q: 13, k: 7 };

  // Move poses use time, distance, lift, scale and angle. Impact poses use direction, lift, angle and two scales.
  const PROFILES = {
    p: { duration: 190, poses: [[.52, .63, .14, 1.06, 0]], strike: [-12, 1.14, .92],
      impact: { name: "slash", color: "#ffcf92", recoil: [.38, .16, 26, .86, .79] } },
    n: { duration: 320, poses: [[.41, .46, .85, 1.04, -8], [.78, .86, .42, 1, 4]], strike: [0, 1.2, .76],
      impact: { name: "stomp", color: "#8aeeff", recoil: [.03, -.18, 0, 1.22, .24] } },
    b: { duration: 250, poses: [[.30, .35, .24, .98, -8], [.73, .85, .21, 1.04, 3]], strike: [17, 1.09, 1.1],
      impact: { name: "cross", color: "#ffd3ff", recoil: [.24, .42, 44, .59, 1.1] } },
    r: { duration: 235, poses: [[.55, .62, 0, 1, 0], [.83, 1.04, 0, 1.1, 0]], strike: [0, 1.19, .83],
      impact: { name: "crush", color: "#ffb66d", recoil: [.69, .03, 12, .75, .54] } },
    q: { duration: 280, poses: [[.27, .35, .48, 1.08, -12], [.69, .83, .38, 1.02, 7]], strike: [-9, 1.21, 1.18],
      impact: { name: "nova", color: "#e2a8ff", recoil: [.18, .61, 116, .27, .27] } },
    k: { duration: 260, poses: [[.37, .48, .16, 1.06, 4], [.61, .54, .05, 1, 0], [.83, .88, .10, 1.04, -3]], strike: [9, 1.04, 1.18],
      impact: { name: "crown", color: "#fff5ad", recoil: [.32, -.04, 70, .78, .72] } },
  };

  function pieceMotion(type, x, y, cell, movingPlatform, capture) {
    const { duration, poses, impact, strike } = PROFILES[type];
    const direction = Math.sign(x) || 1;
    const translate = (dx, dy) => `translate(${Math.round(dx)}px, ${Math.round(dy)}px)`;
    const frames = poses.map(([offset, progress, lift, scale, angle]) => ({
      transform: `${translate(x * progress, y * progress - lift * cell)} rotate(${angle * direction}deg) scale(${scale})`,
      offset,
    }));
    if (capture) {
      const [angle, scaleX, scaleY] = strike;
      frames.push({ transform: `${translate(x, y)} rotate(${angle * direction}deg) scale(${scaleX}, ${scaleY})`, offset: .9 });
    }
    return {
      duration: movingPlatform ? Math.max(duration, SHIFT_MS) : duration,
      frames: [{ transform: "translate(0, 0)" }, ...frames, { transform: translate(x, y) }],
      impact,
      x, y,
    };
  }

  function capturedMotion({ impact, x, y }, cell) {
    const [push, lift, angle, scaleX, scaleY] = impact.recoil;
    const length = Math.hypot(x, y) || 1;
    const side = Math.sign(x) || 1;
    const dx = (x / length) * push * cell;
    const dy = ((y / length) * push - lift) * cell;
    return [
      { transform: "translate(0, 0) rotate(0deg)", opacity: 1 },
      { transform: `translate(${dx * .65}px, ${dy * .65}px) rotate(${angle * side * .75}deg) scale(${scaleX}, ${scaleY})`, opacity: .9, offset: .32 },
      { transform: `translate(${dx}px, ${dy}px) rotate(${angle * side}deg) scale(.18)`, opacity: 0 },
    ];
  }

  function turnMotion(travel, reduced) {
    if (reduced) return { frames: [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .72 }, { opacity: 0 }], duration: 520 };
    return {
      frames: [
        { transform: `translateX(${travel}px)`, opacity: 0, easing: EASE_OUT },
        { transform: "translateX(0)", opacity: 1, offset: .29 },
        { transform: "translateX(0)", opacity: 1, offset: .72, easing: "cubic-bezier(0.77, 0, 0.175, 1)" },
        { transform: `translateX(${-travel}px)`, opacity: 0 },
      ],
      duration: 690,
    };
  }

  function cutInMotion(type, side, reduced) {
    if (reduced) return { duration: type === "b" ? 1120 : 680, frames: [
      { opacity: 0 }, { opacity: 1, offset: .13 }, { opacity: 1, offset: .84 }, { opacity: 0 },
    ] };
    const direction = side === "w" ? -1 : 1;
    return {
      duration: type === "b" ? BISHOP_CUT_IN_MS : CUT_IN_MS,
      frames: [
        { transform: `translateX(${direction * 42}px) scale(.94)`, opacity: 0, easing: EASE_OUT },
        { transform: "translateX(0) scale(1)", opacity: 1, offset: .17 },
        { transform: "translateX(0) scale(1)", opacity: 1, offset: type === "b" ? .9 : .82, easing: EASE_OUT },
        { transform: `translateX(${-direction * 18}px) scale(.98)`, opacity: 0 },
      ],
    };
  }

  function cutInCombat(type, flight, { distance, spriteSize, stageWidth }) {
    const duration = type === "b" ? BISHOP_CUT_IN_MS : CUT_IN_MS;
    const timed = (poses) => poses.map(([time, frame]) => ({ ...frame, offset: time / duration }));
    const direction = Math.sign(distance) || 1;
    const hit = IMPACT_TIMES[type];
    const release = hit + HIT_STOP_MS;
    const ready = { transform: "translate(0, 0)", opacity: 1 };
    const pose = (x, y, extra = "") => ({ transform: `translate(${x}px, ${y}px) ${extra}`.trim(), opacity: 1 });
    const [before, caught, defeated] = capturedMotion(flight, spriteSize * .67);
    const recoil = [[0, before], [hit - 14, { ...before, easing: EASE_OUT }], [hit, caught], [release, { ...caught, easing: EASE_OUT }]];
    let victim = timed([...recoil, [release + 210, defeated], [duration, defeated]]);
    let attacker;
    let camera = null;
    let reveal = null;
    let guards = null;

    if (type === "n") {
      const stomp = pose(distance, spriteSize * .06, "scale(1.2, .68)");
      const settled = pose(distance - direction * spriteSize * .3, -spriteSize * .1, "scale(1.04)");
      attacker = timed([[0, ready], [105, { ...ready, easing: EASE_OUT }],
        [260, pose(distance * .72, -spriteSize * .85, `rotate(${-direction * 12}deg)`)],
        [hit - 80, pose(distance, -spriteSize * 1.05, "scale(1.04)")], [hit, stomp],
        [release, { ...stomp, easing: EASE_OUT }], [release + 74, settled], [duration, settled]]);
    } else if (type === "b") {
      const panStart = release + 248;
      reveal = panStart + 160;
      const fallen = pose(direction * spriteSize * .17, spriteSize * .18, `rotate(${direction * 75}deg) scale(.89)`);
      const gone = { ...fallen, opacity: 0 };
      victim = timed([...recoil, [release + 175, fallen], [panStart, fallen], [reveal, gone], [duration, gone]]);
      const distant = pose(direction * stageWidth * .065, -spriteSize * .17, "scale(.84)");
      const hidden = { ...distant, opacity: 0 };
      attacker = timed([[0, hidden], [reveal, hidden], [reveal + 185, distant], [duration, distant]]);
      const close = { transform: `translateX(${-direction * stageWidth * .14}px) rotate(0deg) scale(1.4)` };
      const turn = { transform: `translateX(${direction * stageWidth * .035}px) rotate(${direction * 5}deg) scale(1.32)` };
      const wide = { transform: `translateX(${direction * stageWidth * .14}px) rotate(0deg) scale(1.29)` };
      camera = timed([[0, close], [panStart, close], [reveal + 25, { ...turn, easing: EASE_OUT }],
        [reveal + 245, wide], [duration, wide]]);
    } else if (type === "r") {
      const offscreen = { ...pose(-direction * (stageWidth * .38 + spriteSize), 0), opacity: 0 };
      const collision = pose(distance, 0, "scale(1.24, .78)");
      const through = pose(distance + direction * spriteSize * .46, 0, "scale(1.13, .88)");
      const exit = { ...pose(distance + direction * (stageWidth * .38 + spriteSize), 0), opacity: 0 };
      attacker = timed([[0, offscreen], [hit - 124, offscreen], [hit - 88, pose(-direction * spriteSize * .35, 0, "scale(1.16, .86)")],
        [hit, collision], [release, collision], [release + 37, through], [release + 144, exit], [duration, exit]]);
    } else if (type === "q") {
      const charge = pose(distance * .035, -spriteSize * .27, "scale(1.12)");
      const unleashed = pose(distance * .08, -spriteSize * .33, "scale(1.22)");
      const rest = pose(0, -spriteSize * .1, "scale(1.06)");
      attacker = timed([[0, ready], [110, { ...ready, easing: EASE_OUT }], [hit - 70, charge], [hit, unleashed],
        [release, { ...unleashed, easing: EASE_OUT }], [release + 153, rest], [duration, rest]]);
    } else if (type === "k") {
      const command = pose(0, -spriteSize * .035, `rotate(${direction * 7}deg)`);
      attacker = timed([[0, ready], [125, { ...ready, easing: EASE_OUT }], [226, command],
        [release, { ...command, easing: EASE_OUT }], [release + 116, ready], [duration, ready]]);
      guards = [-1, 1].map((rank, index) => {
        const start = { ...pose(-direction * spriteSize * .62, rank * spriteSize * .26, "scale(.83)"), opacity: 0 };
        const run = pose(direction * spriteSize * .2, rank * spriteSize * .36);
        const intercept = pose(distance - direction * spriteSize * .22, rank * spriteSize * .18,
          `rotate(${direction * rank * 9}deg) scale(1.14, .91)`);
        const finish = pose(distance - direction * spriteSize * .27, rank * spriteSize * .36);
        return timed([[0, start], [172 + index * 26, start], [hit - 96 + index * 17, run],
          [hit, intercept], [release, { ...intercept, easing: EASE_OUT }], [release + 94, finish], [duration, finish]]);
      });
    } else {
      const strike = { ...flight.frames.at(-2), opacity: 1 };
      const settle = { ...flight.frames.at(-1), opacity: 1 };
      const delay = 105;
      const approach = flight.frames.slice(1, -2).map((frame) => [delay + frame.offset * (hit - delay) / .9, frame]);
      attacker = timed([[0, ready], [delay, { ...ready, easing: EASE_OUT }], ...approach, [hit, strike],
        [release, { ...strike, easing: EASE_OUT }], [release + 65, settle], [duration, settle]]);
    }

    const weight = SHAKE_WEIGHTS[type];
    const shake = [[0, 0], [1, -.36], [-.74, .47], [.53, -.28], [-.28, .18], [.14, -.10], [0, 0]]
      .map(([x, y]) => ({ transform: `translate(${direction * x * weight}px, ${y * weight}px)` }));
    return { duration, attacker, victim, camera, hit, release, hold: HIT_STOP_MS, shake, reveal, guards };
  }

  function checkmateMotion(reduced, winner) {
    const direction = winner === "w" ? 1 : -1;
    const fallen = `translate(${direction * 20}px, 17px) rotate(${direction * 71}deg)`;
    if (reduced) return {
      duration: 1250,
      panel: [{ opacity: 0 }, { opacity: 1, offset: .12 }, { opacity: 1, offset: .84 }, { opacity: 0 }],
      fallen,
    };
    return {
      duration: 1620,
      panel: [{ transform: "scale(.95)", opacity: 0, easing: EASE_OUT },
        { transform: "scale(1)", opacity: 1, offset: .14 }, { transform: "scale(1)", opacity: 1, offset: .85 },
        { transform: "scale(.98)", opacity: 0 }],
      king: [{ transform: "translate(0, 0) rotate(0deg)" }, { transform: "translate(0, 0) rotate(0deg)", offset: .23 },
        { transform: `translate(${direction * -7}px, -8px) rotate(${-direction * 12}deg)`, offset: .35, easing: EASE_OUT },
        { transform: fallen, offset: .57 }, { transform: fallen }],
      seal: [{ transform: "scale(1.72)", opacity: 0 }, { transform: "scale(1.3)", opacity: .85, offset: .21, easing: EASE_OUT },
        { transform: "scale(.86)", opacity: 1, offset: .45 }, { transform: "scale(1.38)", opacity: .1, offset: .69 },
        { transform: "scale(1.5)", opacity: 0 }],
      title: [{ transform: "translateY(10px)", opacity: 0 }, { transform: "translateY(10px)", opacity: 0, offset: .34, easing: EASE_OUT },
        { transform: "translateY(0)", opacity: 1, offset: .55 }, { transform: "translateY(0)", opacity: 1 }],
    };
  }

  return { EASE_OUT, SHIFT_MS, pieceMotion, capturedMotion, turnMotion, cutInMotion, cutInCombat, checkmateMotion };
})();
