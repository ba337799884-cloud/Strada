// Tiny vector/math adapter for the STRADA route survey.
// The map viewer itself uses Three.js; this keeps the survey testable in Node.
export class Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
}

export const MathUtils = Object.freeze({
  clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  },
  lerp(start, end, alpha) {
    return start + (end - start) * alpha;
  }
});