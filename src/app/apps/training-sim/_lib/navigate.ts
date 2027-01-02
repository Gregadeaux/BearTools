// Finds the shortest way around the hubs, pillars and towers: the corners of every obstacle are the only places a
// shortest path can bend, so it searches those.
import { CHASSIS } from "./drive-config";
import { FIELD, OBSTACLES } from "./field";
import { distance, type Vec } from "./math";

type Rect = { x0: number; x1: number; y0: number; y1: number };
/** Room for a robot driving square to the field, with a little to spare. */
const ROOM = CHASSIS.half + 0.03;
const grow = (box: Rect, by: number): Rect => ({ x0: box.x0 - by, x1: box.x1 + by, y0: box.y0 - by, y1: box.y1 + by });

const blocked = OBSTACLES.map((box) => grow(box, ROOM));
const nodes: Vec[] = OBSTACLES.flatMap((box) => {
  const r = grow(box, ROOM + 0.06);
  return [{ x: r.x0, y: r.y0 }, { x: r.x0, y: r.y1 }, { x: r.x1, y: r.y0 }, { x: r.x1, y: r.y1 }];
}).filter((p) =>
  p.x > CHASSIS.half && p.x < FIELD.length - CHASSIS.half && p.y > CHASSIS.half && p.y < FIELD.width - CHASSIS.half &&
  !blocked.some((r) => p.x > r.x0 && p.x < r.x1 && p.y > r.y0 && p.y < r.y1));

function crosses(a: Vec, b: Vec, r: Rect): boolean {
  let from = 0;
  let to = 1;
  for (const [start, delta, low, high] of [[a.x, b.x - a.x, r.x0, r.x1], [a.y, b.y - a.y, r.y0, r.y1]]) {
    if (Math.abs(delta) < 1e-9) {
      if (start <= low || start >= high) return false;
      continue;
    }
    const t1 = (low - start) / delta;
    const t2 = (high - start) / delta;
    from = Math.max(from, Math.min(t1, t2));
    to = Math.min(to, Math.max(t1, t2));
    if (from >= to) return false;
  }
  return true;
}

/** Steps a point out of the space where a robot's center can't be. */
function freed(p: Vec): Vec {
  for (const r of blocked) {
    if (p.x <= r.x0 || p.x >= r.x1 || p.y <= r.y0 || p.y >= r.y1) continue;
    const ways = [
      { far: p.x - r.x0, to: { x: r.x0 - 0.01, y: p.y } }, { far: r.x1 - p.x, to: { x: r.x1 + 0.01, y: p.y } },
      { far: p.y - r.y0, to: { x: p.x, y: r.y0 - 0.01 } }, { far: r.y1 - p.y, to: { x: p.x, y: r.y1 + 0.01 } },
    ].sort((a, b) => a.far - b.far);
    return ways[0].to;
  }
  return p;
}

const clear = (a: Vec, b: Vec) => !blocked.some((r) => crosses(a, b, r));
const links = nodes.map((a) => nodes.map((b) => (a !== b && clear(a, b) ? distance(a, b) : Infinity)));

/** The points to drive through, the start and the goal included. */
export function findPath(start: Vec, goal: Vec): Vec[] {
  const a = freed(start);
  const b = freed(goal);
  if (clear(a, b)) return [start, b];
  const cost = nodes.map((node) => (clear(a, node) ? distance(a, node) : Infinity));
  const from = nodes.map(() => -1);
  const done = nodes.map(() => false);
  const toGoal = nodes.map((node) => (clear(node, b) ? distance(node, b) : Infinity));
  let best = -1;
  let total = Infinity;
  for (;;) {
    let next = -1;
    for (let i = 0; i < nodes.length; i++) if (!done[i] && cost[i] < (next < 0 ? Infinity : cost[next])) next = i;
    if (next < 0 || cost[next] >= total) break;
    done[next] = true;
    if (cost[next] + toGoal[next] < total) {
      total = cost[next] + toGoal[next];
      best = next;
    }
    for (let i = 0; i < nodes.length; i++) {
      const through = cost[next] + links[next][i];
      if (through < cost[i]) {
        cost[i] = through;
        from[i] = next;
      }
    }
  }
  if (best < 0) return [start, b];
  const path = [b];
  for (let i = best; i >= 0; i = from[i]) path.unshift(nodes[i]);
  return [start, ...path];
}

/** The point this far along a path. */
export function along(path: Vec[], far: number): Vec {
  let left = far;
  for (let i = 1; i < path.length; i++) {
    const long = distance(path[i - 1], path[i]);
    if (long > left && long > 0) {
      const k = left / long;
      return { x: path[i - 1].x + (path[i].x - path[i - 1].x) * k, y: path[i - 1].y + (path[i].y - path[i - 1].y) * k };
    }
    left -= long;
  }
  return path[path.length - 1];
}

export const pathLength = (path: Vec[]) => path.slice(1).reduce((sum, p, i) => sum + distance(path[i], p), 0);
