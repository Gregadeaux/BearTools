// The driver's head. Their feet stay behind the wall, but like a real driver they lean, step aside and rise a little to
// keep the robot in sight, and their eyes follow it. No drawing in here, so it also runs in Node.
import { CHASSIS } from "./drive-config";
import { BLOCKERS, STATIONS, TOWER, type Box, type StationId } from "./field";
import { goalPoint, HUB, type Goal } from "./goals";
import { clamp, distance, type Vec } from "./math";
import { corners, type Robot } from "./physics";

export type Point = Vec & { z: number };
/** What the camera needs. Angles in radians: yaw to the left and pitch up from straight across the field. */
export type View = { eye: Point; yaw: number; pitch: number; roll: number; fov: number };
export type Look = {
  /** Keeps the horizon level, and moves the head half as fast. */
  steady: boolean;
  /** 0 always sees the same width, 1 keeps the robot about the same size on the screen. */
  zoom: number;
  /** Width of the picture divided by its height. */
  aspect: number;
};

/** Eyes of someone standing behind the shelf. ESTIMATE, as is how far people lean. */
const STAND = { x: -0.65, z: 1.62 };
const ROLL = 0.11;
const WIDE = 58 * (Math.PI / 180);
const NARROW = 24 * (Math.PI / 180);
/** How far below the robot the eyes look, as a share of the height of the picture. */
const LOW = 0.09;

type Lean = { side: number; forward: number; up: number };
const UPRIGHT: Lean = { side: 0, forward: 0, up: 0 };
const LEANS: Lean[] = Array.from({ length: 11 }, (_, i) => (i - 5) * 0.15).flatMap((side) =>
  [0, 0.35].flatMap((forward) => [0, 0.1].map((up) => ({ side, forward, up }))),
);

/** Whether a box is in the way between two points. */
function hides(box: Box, from: Point, to: Point): boolean {
  let enter = 0;
  let leave = 1;
  const clip = (start: number, end: number, low: number, high: number) => {
    const way = end - start;
    if (Math.abs(way) < 1e-9) return start > low && start < high;
    const a = (low - start) / way;
    const b = (high - start) / way;
    enter = Math.max(enter, Math.min(a, b));
    leave = Math.min(leave, Math.max(a, b));
    return enter < leave;
  };
  return (
    clip(from.x, to.x, box.x0, box.x1) && clip(from.y, to.y, box.y0, box.y1) && clip(from.z, to.z, box.z0, box.z1)
  );
}

export const sees = (eye: Point, at: Point) => !BLOCKERS.some((box) => hides(box, eye, at));

type Sight = { at: Point; weight: number };

/** What a driver wants to see: their robot where it will be in a moment, the space around it, and the closest opponent. */
function sights(robot: Robot, other: Robot | null): Sight[] {
  const soon = { x: robot.vx * 0.3, y: robot.vy * 0.3 };
  const at = (p: Vec, z: number, weight: number): Sight => ({ at: { x: p.x + soon.x, y: p.y + soon.y, z }, weight });
  const around = CHASSIS.half * 2.2;
  const list = [
    at(robot, CHASSIS.height, 2),
    ...corners(robot).flatMap((corner) => [at(corner, 0.1, 1), at(corner, CHASSIS.height * 0.9, 1)]),
    // These pull the head to the right side before the robot itself comes into view.
    ...[[around, 0], [-around, 0], [0, around], [0, -around]].map(([x, y]) => at({ x: robot.x + x, y: robot.y + y }, 0.1, 0.8)),
    at({ x: robot.x + robot.vx * 0.5, y: robot.y + robot.vy * 0.5 }, 0.1, 1.5),
  ];
  if (other && distance(other, robot) < 3) list.push({ at: { x: other.x, y: other.y, z: 0.4 }, weight: 1.5 });
  return list;
}

const eyeAt = (y: number, lean: Lean): Point => ({ x: STAND.x + lean.forward, y: y + lean.side, z: STAND.z + lean.up });

/** Nobody puts their nose behind the closed wall at the tower. Next to it they lean forward, to look past its edge. */
function comfortable(y: number, { side, forward }: Lean) {
  const gap = Math.abs(y + side - TOWER.y) - TOWER.wall / 2;
  return gap > (forward ? 0.25 : 0.7);
}

/** The lean that shows the most for the least effort. */
export function chooseLean(y: number, robot: Robot, other: Robot | null, now: Lean = UPRIGHT): Lean {
  const wanted = sights(robot, other);
  const total = wanted.reduce((sum, { weight }) => sum + weight, 0);
  // Everybody drifts a little to the side they look at.
  const drift = clamp((robot.y - y) * 0.06, -0.2, 0.2);
  let best = -Infinity;
  let choice = now;
  for (const lean of LEANS) {
    if (!comfortable(y, lean)) continue;
    const eye = eyeAt(y, lean);
    const seen = wanted.reduce((sum, { at, weight }) => sum + (sees(eye, at) ? weight : 0), 0) / total;
    const effort = 0.35 * ((lean.side - drift) / 0.75) ** 2 + (lean.forward ? 0.05 : 0) + (lean.up ? 0.03 : 0);
    const score = seen - effort + (lean === now ? 0.05 : 0);
    if (score > best) {
      best = score;
      choice = lean;
    }
  }
  return choice;
}

/** Moves to where it is pulled without overshooting, like a hand or a head does. */
class Spring {
  private speed = 0;
  constructor(public at: number) {}
  pull(to: number, pace: number, dt: number) {
    const gap = this.at - to;
    const change = this.speed + pace * gap;
    const fade = Math.exp(-pace * dt);
    this.at = to + (gap + change * dt) * fade;
    this.speed = (change - pace * (gap + change * dt)) * fade;
  }
}

/** Seconds between two decisions to move the head. */
const DECIDE = 0.1;
const MOVE = 5;
const EYES = 10;

export class Head {
  private readonly y: number;
  private lean = UPRIGHT;
  private wait = 0;
  private readonly side = new Spring(0);
  private readonly forward = new Spring(0);
  private readonly up = new Spring(0);
  private readonly yaw: Spring;
  private readonly pitch: Spring;
  private readonly fov: Spring;

  constructor(station: StationId, robot: Robot, others: Robot[], goal: Goal, look: Look) {
    this.y = STATIONS.find(({ id }) => id === station)!.y;
    const { yaw, pitch, fov } = this.aim(eyeAt(this.y, UPRIGHT), robot, others, goal, look);
    this.yaw = new Spring(yaw);
    this.pitch = new Spring(pitch);
    this.fov = new Spring(fov);
  }

  /** Moves the head on by `dt` seconds. */
  update(dt: number, robot: Robot, others: Robot[], goal: Goal, look: Look): View {
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = DECIDE;
      this.lean = chooseLean(this.y, robot, closest(robot, others), this.lean);
    }
    const pace = look.steady ? MOVE / 2 : MOVE;
    this.side.pull(this.lean.side, pace, dt);
    this.forward.pull(this.lean.forward, pace, dt);
    this.up.pull(this.lean.up, pace, dt);
    const lean = { side: this.side.at, forward: this.forward.at, up: this.up.at };
    const eye = eyeAt(this.y, lean);
    const wanted = this.aim(eye, robot, others, goal, look);
    this.yaw.pull(wanted.yaw, EYES, dt);
    this.pitch.pull(wanted.pitch, EYES, dt);
    this.fov.pull(wanted.fov, 1.8, dt);
    return {
      eye, yaw: this.yaw.at, pitch: this.pitch.at, roll: look.steady ? 0 : lean.side * ROLL, fov: this.fov.at,
    };
  }

  /** Where to look and how wide: at the robot, a little towards what matters next, with both in the picture. */
  private aim(eye: Point, robot: Robot, others: Robot[], goal: Goal, { zoom, aspect }: Look) {
    // Eyes run ahead of a moving target just enough to stay on it.
    const ahead = 2 / EYES;
    const me = angles(eye, { x: robot.x + robot.vx * ahead, y: robot.y + robot.vy * ahead, z: robot.z + 0.25 });
    const next = focus(goal, robot, others);
    const to = next ? angles(eye, { ...next, z: 0.2 }) : me;
    const far = Math.hypot(robot.x - eye.x, robot.y - eye.y, eye.z);
    const close = clamp((2 * CHASSIS.half) / far / 0.16, NARROW, WIDE);
    const fov = WIDE + (close - WIDE) * zoom;
    const yaw = me.yaw + clamp((to.yaw - me.yaw) * 0.35, -0.2, 0.2);
    // A little below the robot, because the floor in front of it says more than the air above it.
    const pitch = clamp(me.pitch + clamp((to.pitch - me.pitch) * 0.35, -0.1, 0.1) - fov * LOW, -1.15, 0.2);

    const fits = (at: { yaw: number; pitch: number }) =>
      2 * Math.atan(Math.max(Math.tan(Math.min(1.2, Math.abs(at.yaw - yaw))) / aspect, Math.tan(Math.abs(at.pitch - pitch))) * 1.2);
    return { yaw, pitch, fov: clamp(Math.max(fov, fits(to), fits(me)), NARROW, WIDE * 1.1) };
  }
}

function closest(robot: Robot, others: Robot[]): Robot | null {
  return others.reduce<Robot | null>((best, one) => (!best || distance(one, robot) < distance(best, robot) ? one : best), null);
}

/** The place a driver keeps an eye on next to their own robot. */
function focus(goal: Goal, robot: Robot, others: Robot[]): Vec | null {
  if (goal.type === "aim") return HUB;
  if (goal.type === "evade" || goal.type === "guard") return closest(robot, others);
  return goalPoint(goal, robot);
}

function angles(eye: Point, at: Point) {
  const x = at.x - eye.x;
  const y = at.y - eye.y;
  return { yaw: Math.atan2(y, x), pitch: Math.atan2(at.z - eye.z, Math.hypot(x, y)) };
}
