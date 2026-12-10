const MovingChessCapture = (() => {
  // Each row shares the same centered pivot and frame layout in build-pixelfx-captures.mjs.
  const rows = { slash: 0, stomp: 1, cross: 2, crush: 3, nova: 4, crown: 5 };
  const frameCount = 18;
  const contact = 3;

  function play(host, effect, { size, hit, lead = 0, hold = 0, recovery, flip, still = false, cutIn = false }) {
    const burst = host.ownerDocument.createElement("span");
    burst.className = "capture-burst";
    burst.dataset.effect = effect;
    burst.setAttribute("aria-hidden", "true");
    burst.style.width = `${size}px`;
    burst.style.backgroundPositionY = `${rows[effect] * 20}%`;
    burst.style.scale = flip ? "-1 1" : "1 1";
    const floor = effect === "stomp" ? size * .085 : 0;
    burst.style.marginTop = `${floor + (cutIn ? size * .04 : 0)}px`;
    host.append(burst);

    const position = (frame) => `${100 * frame / (frameCount - 1)}%`;
    if (still) {
      burst.style.backgroundPositionX = position(contact + 2);
      burst.style.opacity = ".82";
      return;
    }

    const duration = lead + hold + recovery;
    const key = (frame, at) => ({ backgroundPositionX: position(frame), opacity: 1, offset: at / duration, easing: "steps(1, end)" });
    const frames = [];
    if (lead) {
      for (let i = 0; i < contact; i += 1) frames.push(key(i, i * lead / contact));
    }
    frames.push(key(contact, lead));
    for (let i = contact + 1; i < frameCount; i += 1) {
      const elapsed = (i - contact) * recovery / (frameCount - 1 - contact);
      frames.push(key(i, lead + hold + elapsed));
    }
    const animation = burst.animate(frames, { delay: hit - lead, duration });
    animation.onfinish = () => burst.remove();
  }

  return { play };
})();
