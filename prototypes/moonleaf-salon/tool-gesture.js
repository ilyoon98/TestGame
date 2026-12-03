"use strict";

// Normalized illustration positions are converted to distances on its 4:3 surface.
const ILLUSTRATION_ASPECT = 4 / 3;
const DEFAULT_TARGET_RADIUS = 6.4;

function segmentHit(start, end, target, after = 0) {
  const dx = end.x - start.x;
  const dy = (end.y - start.y) / ILLUSTRATION_ASPECT;
  const ax = target.x - start.x;
  const ay = (target.y - start.y) / ILLUSTRATION_ASPECT;
  const length = dx * dx + dy * dy;
  const projection = length > 0 ? (ax * dx + ay * dy) / length : after;
  const along = Math.max(after, Math.min(1, projection));
  const distance = Math.hypot(ax - along * dx, ay - along * dy);
  return distance <= (target.radius ?? DEFAULT_TARGET_RADIUS) ? along : null;
}

class ToolGesture {
  #points;
  #lastPosition;
  #next = 0;

  constructor(points, start) {
    this.#points = points;
    this.#lastPosition = start;
  }

  get next() { return this.#next; }

  move(position) {
    let after = 0;
    while (this.#next < this.#points.length) {
      const hit = segmentHit(this.#lastPosition, position, this.#points[this.#next], after);
      if (hit === null) break;
      this.#next += 1;
      after = hit;
    }
    this.#lastPosition = position;
    return this.#next === this.#points.length && segmentHit(position, position, this.#points.at(-1)) !== null;
  }
}
