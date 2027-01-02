// Cones that tip over and slide away when a robot hits them. They weigh too little to slow the robot down.
import { CHASSIS } from "./drive-config";
import { FIELD } from "./field";
import { clamp, type Vec } from "./math";
import type { Robot } from "./physics";

/** An 18 inch traffic cone, and how wide it is at bumper height. */
export const CONE = { height: 0.46, base: 0.14, radius: 0.1 };

export type Cone = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  standing: boolean;
  /** How far it has tipped over, 0 to 1, and which way. */
  tipped: number;
  way: number;
};

export const makeCone = ({ x, y }: Vec): Cone => ({ x, y, vx: 0, vy: 0, standing: true, tipped: 0, way: 0 });

/** Pushes the cone out of a robot's way. True when that knocked it over. */
export function bumpCone(cone: Cone, robot: Robot): boolean {
  const dx = cone.x - robot.x;
  const dy = cone.y - robot.y;
  const room = CHASSIS.half + CONE.radius;
  if (Math.abs(dx) > room * 1.5 || Math.abs(dy) > room * 1.5) return false;
  const c = Math.cos(robot.heading);
  const s = Math.sin(robot.heading);
  const ahead = dx * c + dy * s;
  const left = -dx * s + dy * c;
  const near = { x: clamp(ahead, -CHASSIS.half, CHASSIS.half), y: clamp(left, -CHASSIS.half, CHASSIS.half) };
  const inside = near.x === ahead && near.y === left;
  if (!inside && Math.hypot(ahead - near.x, left - near.y) > CONE.radius) return false;

  // Out through the closest side, at least as fast as that side moves.
  const sideways = Math.abs(left) > Math.abs(ahead);
  const sign = Math.sign(sideways ? left : ahead) || 1;
  const out = sideways ? { x: -s * sign, y: c * sign } : { x: c * sign, y: s * sign };
  const deep = room - Math.abs(sideways ? left : ahead);
  cone.x += out.x * deep;
  cone.y += out.y * deep;
  const side = { x: robot.vx - robot.omega * dy, y: robot.vy + robot.omega * dx };
  const push = Math.max(0, side.x * out.x + side.y * out.y) + 0.4;
  cone.vx = side.x * 0.6 + out.x * push * 0.6;
  cone.vy = side.y * 0.6 + out.y * push * 0.6;
  const fell = cone.standing;
  if (fell) cone.way = Math.atan2(cone.vy, cone.vx);
  cone.standing = false;
  return fell;
}

export function slideCone(cone: Cone, dt: number) {
  if (cone.standing) return;
  cone.tipped = Math.min(1, cone.tipped + dt / 0.25);
  const speed = Math.hypot(cone.vx, cone.vy);
  if (speed < 0.01) return;
  const kept = Math.max(0, speed - 4 * dt) / speed;
  cone.vx *= kept;
  cone.vy *= kept;
  cone.x = clamp(cone.x + cone.vx * dt, CONE.base, FIELD.length - CONE.base);
  cone.y = clamp(cone.y + cone.vy * dt, CONE.base, FIELD.width - CONE.base);
}
