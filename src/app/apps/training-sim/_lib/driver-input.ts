// From sticks to what the robot is asked to do, the way our robot code does it.
import { STICKS } from "./drive-config";
import { clamp } from "./math";
import type { Command } from "./physics";

/** As the driver sees it: forward is away from them, left is their left, spin is counterclockwise. All -1 to 1. */
export type Sticks = { forward: number; left: number; spin: number; lock: boolean };
export const IDLE: Sticks = { forward: 0, left: 0, spin: 0, lock: false };

const shape = (value: number, deadband: number) =>
  Math.sign(value) * clamp((Math.abs(value) - deadband) / (1 - deadband), 0, 1) ** STICKS.curve;

/** Blue drivers look along +x, so their sticks already match the field. */
export function toCommand(sticks: Sticks): Command {
  const size = Math.min(1, Math.hypot(sticks.forward, sticks.left));
  const speed = shape(size, STICKS.driveDeadband) * STICKS.speed;
  const angle = Math.atan2(sticks.left, sticks.forward);
  return {
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    omega: shape(sticks.spin, STICKS.turnDeadband) * STICKS.spin,
    lock: sticks.lock,
  };
}
