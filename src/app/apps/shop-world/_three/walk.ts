// How bears get around. Your own bear and everyone else's follow the same rules,
// so a walk looks the same on every screen and only its start and end have to be sent.
import type { Level } from "./level";

export type Ground = Pick<Level, "bounds" | "obstacles">;
export type Point = { x: number; z: number };

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** The nearest place to this one where a bear can stand. */
export function standable(ground: Ground, { x, z }: Point): Point {
  for (const obstacle of ground.obstacles) {
    const dx = x - obstacle.x;
    const dz = z - obstacle.z;
    const away = Math.hypot(dx, dz);
    if (away >= obstacle.radius) continue;
    // From the exact middle, step out to the front.
    x = obstacle.x + (away ? dx / away : 0) * obstacle.radius;
    z = obstacle.z + (away ? dz / away : 1) * obstacle.radius;
  }
  return { x: clamp(x, -ground.bounds.x, ground.bounds.x), z: clamp(z, -ground.bounds.back, ground.bounds.front) };
}

/** One step of `length` in a direction (dx, dz) of length 1. Goes around whatever is in the way, at the same speed. */
export function step(ground: Ground, from: Point, dx: number, dz: number, length: number): Point {
  let x = from.x + dx * length;
  let z = from.z + dz * length;
  for (const obstacle of ground.obstacles) {
    if (Math.hypot(x - obstacle.x, z - obstacle.z) >= obstacle.radius) continue;
    const outX = from.x - obstacle.x;
    const outZ = from.z - obstacle.z;
    // Around on the side that is shorter. Straight at the middle, everyone picks the same side.
    const side = dz * outX - dx * outZ >= 0 ? 1 : -1;
    const angle = Math.atan2(outZ, outX) + (side * length) / obstacle.radius;
    x = obstacle.x + Math.cos(angle) * obstacle.radius;
    z = obstacle.z + Math.sin(angle) * obstacle.radius;
  }
  return { x: clamp(x, -ground.bounds.x, ground.bounds.x), z: clamp(z, -ground.bounds.back, ground.bounds.front) };
}
