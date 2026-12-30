// Where the balls go: along each block's path, block to block, then through the air to the box.
import { getBlock, type BlockSlot } from "../../_lib/blocks";
import { SLOT_AT, type BlockModel, type PathPoint } from "../../_three/blocks";

export const BALLS = 26;
/** The box stands this far behind the robot. */
export const BOX_Z = -15;

const LANES = [-0.8, 0.35, -0.3, 0.85];
const GRAVITY = 20;
const LAUNCH = 16.4;
const SPEED = 6.5;
const GAP = 1.35;
const AIR_TIME = 2.6;

type Spot = [x: number, y: number, z: number];
type Shot = { angle: number; turn: number };
export type Mounted = { id: string; model: BlockModel };
export type Robot = Partial<Record<BlockSlot, Mounted>>;

export type Run = {
  points: (PathPoint & { far: number })[];
  length: number;
  /** Why balls can't get through, in words for the person. */
  stop: string | null;
  shot: Shot | null;
};

const named = (mounted: Mounted) => (getBlock(mounted.id)?.name ?? "block").toLowerCase();

export function planRun(robot: Robot, knobOf: (id: string) => number): Run {
  const points: Run["points"] = [];
  let length = 0;
  const end = (stop: string | null, shot: Shot | null = null): Run => ({ points, length, stop, shot });

  /** Adds the block's path. Gives the reason when balls can't get through it. */
  const follow = (slot: BlockSlot, mounted: Mounted): string | null => {
    const path = mounted.model.path?.(knobOf(mounted.id));
    if (!path) return `Balls stop here. The ${named(mounted)} doesn't move them along.`;
    if (typeof path === "string") return path;
    const [x, y, z] = SLOT_AT[slot];
    for (const p of path) {
      const next = { x: p.x + x, y: p.y + y, z: p.z + z, spread: p.spread };
      const last = points.at(-1);
      if (last) length += Math.hypot(next.x - last.x, next.y - last.y, next.z - last.z);
      points.push({ ...next, far: length });
    }
    return null;
  };

  const { front, middle, rear } = robot;
  if (!front) return end("Nothing picks the balls up. Add an intake.");
  const stopInFront = follow("front", front);
  if (stopInFront) return end(stopInFront);
  if (!middle) return end("Balls stop here. Add an indexer to carry them back.");
  const stopInMiddle = follow("middle", middle);
  if (stopInMiddle) return end(stopInMiddle);
  if (!rear) return end("Balls have nowhere to go. Add a shooter.");
  if (getBlock(rear.id)?.needsSingle && !getBlock(middle.id)?.sendsSingle)
    return end(`Jam! The ${named(rear)} takes one ball at a time, and the ${named(middle)} sends them side by side.`);
  const stopInRear = follow("rear", rear);
  if (stopInRear) return end(stopInRear);
  const shot = rear.model.shot?.(knobOf(rear.id));
  return shot ? end(null, shot) : end(`The ${named(rear)} doesn't throw the balls anywhere.`);
}

/** The place on the route after `far` units, for a ball in this lane. */
function along(run: Run, far: number, lane: number): Spot {
  const { points } = run;
  let i = 1;
  while (i < points.length - 1 && points[i].far < far) i++;
  const a = points[i - 1];
  const b = points[i];
  const k = Math.max(0, Math.min(1, (far - a.far) / (b.far - a.far || 1)));
  const spread = a.spread + (b.spread - a.spread) * k;
  return [a.x + (b.x - a.x) * k + lane * spread, a.y + (b.y - a.y) * k, a.z + (b.z - a.z) * k];
}

function flying(from: Spot, shot: Shot, t: number): Spot {
  const angle = (shot.angle * Math.PI) / 180;
  const out = LAUNCH * Math.cos(angle) * t;
  return [
    from[0] - Math.sin(shot.turn) * out,
    from[1] + LAUNCH * Math.sin(angle) * t - (GRAVITY * t * t) / 2,
    from[2] - Math.cos(shot.turn) * out,
  ];
}

/** How long a ball flies until it has come down to this height. */
function timeDownTo(from: Spot, shot: Shot, height: number): number {
  const up = LAUNCH * Math.sin((shot.angle * Math.PI) / 180);
  return (up + Math.sqrt(Math.max(0, up * up + 2 * GRAVITY * (from[1] - height)))) / GRAVITY;
}

/** Null when a shot lands in the box, else what is wrong with it. */
export function missedBy(run: Run): string | null {
  if (!run.shot) return null;
  const from = along(run, run.length, 0);
  const [x, , z] = flying(from, run.shot, timeDownTo(from, run.shot, 2.6));
  if (Math.abs(x) > 2.1) return `Missing to the ${x < 0 ? "left" : "right"}. Change the aim.`;
  if (z > BOX_Z + 1.6) return "Falling short. Change the hood angle.";
  if (z < BOX_Z - 1.6) return "Going too far. Change the hood angle.";
  return null;
}

export type BallSpot = {
  at: Spot;
  /** Set while the ball is in the box: a name for this one landing, so it counts once. */
  landed?: string;
};

/** Where ball number `i` is, `t` seconds after the run began. Null when it can't be seen. */
export function ballAt(run: Run, i: number, t: number): BallSpot | null {
  if (run.points.length < 2) return null;
  const age = t - 0.5 - (i * GAP) / SPEED;
  if (age < 0) return null;
  const lane = LANES[i % LANES.length];

  if (run.stop || !run.shot) {
    // They pile up behind the place where they stop.
    if (i > Math.floor(run.length / 1.1) + 2) return null;
    const tight = run.points[run.points.length - 1].spread > 0.5 ? 0.55 : 1.12;
    const last = run.length - i * tight;
    if (last < 0) return null;
    return { at: along(run, Math.max(0.01, Math.min(age * SPEED, last)), lane) };
  }

  const inside = run.length / SPEED;
  const lap = Math.max((BALLS * GAP) / SPEED, inside + AIR_TIME);
  const time = age % lap;
  if (time < inside) return { at: along(run, time * SPEED, lane) };
  const air = time - inside;
  if (air >= AIR_TIME - 0.2) return null;

  const from = along(run, run.length, lane);
  const down = timeDownTo(from, run.shot, 0.8);
  const [downX, , downZ] = flying(from, run.shot, down);
  const goesIn = Math.abs(downX) < 2.4 && Math.abs(downZ - BOX_Z) < 2.2;
  const at: Spot =
    goesIn && air > down
      ? [Math.max(-1.8, Math.min(1.8, downX)), 0.8, Math.max(BOX_Z - 1.1, Math.min(BOX_Z + 1.1, downZ))]
      : flying(from, run.shot, air);
  const inBox = air > 0.4 && at[1] < 2.4 && Math.abs(at[0]) < 2.2 && Math.abs(at[2] - BOX_Z) < 1.7;
  at[1] = Math.max(inBox ? 0.7 : 0.5, at[1]);
  return inBox ? { at, landed: `${i}-${Math.floor(age / lap)}` } : { at };
}
