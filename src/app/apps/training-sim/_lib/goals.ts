// What a driver has to do, and when it counts as done.
import { CHASSIS } from "./drive-config";
import { BARRIER, FIELD, HUB_X, ZONE_DEPTH } from "./field";
import { clamp, distance, wrap, type Vec } from "./math";
import { corners, type Robot } from "./physics";

export type Goal =
  /** Whole robot inside the blue alliance zone. */
  | { type: "home" }
  /** Whole robot past the blue hub, bumps and trenches. */
  | { type: "out" }
  /** Across the line from `left` to `right`, with `left` on the left. */
  | { type: "gate"; left: Vec; right: Vec }
  /** Robot's center inside the circle. */
  | { type: "spot"; x: number; y: number; radius: number }
  /** Standing still with the whole robot in the box and its front along `heading`. */
  | { type: "park"; x: number; y: number; heading: number }
  /** Counts every moment the robot's center is inside the circle. */
  | { type: "hold"; x: number; y: number; radius: number }
  /** Counts every moment the robot circles the blue hub with its front pointed at it. */
  | { type: "aim" }
  /** Lasts until another robot touches you. */
  | { type: "evade" }
  /** Lasts until the red robot has been completely inside its own zone this many times. */
  | { type: "guard"; trips: number };

export const HUB: Vec = { x: HUB_X, y: FIELD.width / 2 };
/** Half the side of a parking box. */
export const BOX = CHASSIS.half + 0.2;
const AIM = { error: 10 * (Math.PI / 180), pace: 1, far: 4.5 };

export const GOAL_TEXT: Record<Goal["type"], string> = {
  home: "Get your whole robot into your zone",
  out: "Get your whole robot out past the hub",
  gate: "Drive through the bright gate, the way the arrows point",
  spot: "Drive into the bright circle",
  park: "Stop inside the box with your front at the arrow",
  hold: "Stay in the circle",
  aim: "Circle the hub and keep your front pointed at it",
  evade: "Don't let the red robot touch you",
  guard: "Keep the red robot out of its zone at the far end",
};

/** Whether moving from `from` to here crossed the gate the right way. */
function crossed({ left, right }: { left: Vec; right: Vec }, from: Vec, to: Vec): boolean {
  const line = { x: right.x - left.x, y: right.y - left.y };
  const side = (p: Vec) => (p.y - left.y) * line.x - (p.x - left.x) * line.y;
  const before = side(from);
  const after = side(to);
  if (!(before < 0 && after >= 0)) return false;
  const k = before / (before - after);
  const at = { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  const along = ((at.x - left.x) * line.x + (at.y - left.y) * line.y) / (line.x ** 2 + line.y ** 2);
  return along >= 0 && along <= 1;
}

/** Whether the robot is where the goal wants it, this moment. `from` is where it was a moment ago. */
export function meets(goal: Goal, robot: Robot, from: Vec): boolean {
  switch (goal.type) {
    case "home": return corners(robot).every((p) => p.x < ZONE_DEPTH);
    case "out": return corners(robot).every((p) => p.x > BARRIER.far);
    case "gate": return crossed(goal, from, robot);
    case "spot":
    case "hold": return distance(robot, goal) <= goal.radius;
    case "park":
      return (
        Math.hypot(robot.vx, robot.vy) < 0.1 &&
        Math.abs(wrap(robot.heading - goal.heading)) < Math.PI / 4 &&
        corners(robot).every((p) => {
          const c = Math.cos(goal.heading);
          const s = Math.sin(goal.heading);
          const dx = p.x - goal.x;
          const dy = p.y - goal.y;
          return Math.abs(dx * c + dy * s) <= BOX && Math.abs(-dx * s + dy * c) <= BOX;
        })
      );
    case "aim": {
      const to = { x: HUB.x - robot.x, y: HUB.y - robot.y };
      const far = Math.hypot(to.x, to.y);
      const around = Math.abs(robot.vx * to.y - robot.vy * to.x) / far;
      return far < AIM.far && around > AIM.pace && Math.abs(wrap(Math.atan2(to.y, to.x) - robot.heading)) < AIM.error;
    }
    case "evade":
    case "guard": return false;
  }
}

/** The red robot's own home and out. */
export const inRedZone = (robot: Robot) => corners(robot).every((p) => p.x > FIELD.length - ZONE_DEPTH);
export const outOfRed = (robot: Robot) => corners(robot).every((p) => p.x < FIELD.length - BARRIER.far);

/** The spot someone driving to this goal is heading for. Defenders guess with it. */
export function goalPoint(goal: Goal, from: Vec): Vec {
  const y = clamp(from.y, 0.7, FIELD.width - 0.7);
  switch (goal.type) {
    case "home": return { x: ZONE_DEPTH - 0.7, y };
    case "out": return { x: BARRIER.far + 0.7, y };
    case "gate": return { x: (goal.left.x + goal.right.x) / 2, y: (goal.left.y + goal.right.y) / 2 };
    case "spot":
    case "park":
    case "hold": return goal;
    default: return from;
  }
}
