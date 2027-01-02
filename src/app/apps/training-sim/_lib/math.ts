export type Vec = { x: number; y: number };

export const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));
export const length = (v: Vec) => Math.hypot(v.x, v.y);
export const DEGREE = Math.PI / 180;
export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y);

/** The same angle between -π and π. */
export function wrap(angle: number): number {
  const turned = (angle + Math.PI) % (2 * Math.PI);
  return (turned < 0 ? turned + 2 * Math.PI : turned) - Math.PI;
}

/** Repeatable random numbers from 0 to 1, so a headless test plays out the same way twice (mulberry32). */
export function makeRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
