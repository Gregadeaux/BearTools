// Where people come in. Everyone has a spot of their own, so a team that opens the shop together doesn't stand in one pile.
import type { PersonId } from "../_lib/types";
import type { Level } from "./level";
import { standable, type Point } from "./walk";

/** How far apart the spots are, and how many times more behind each other, so nobody is hidden. */
const APART = 2.1;
const BEHIND = 3;
/** The floor is tried this finely. */
const STEP = 0.5;

export type Start = Point & {
  /** This many spots around it are used. */
  spots: number;
  /** Whether a bear may come in here: not on a text, in front of a door or out of sight. */
  free(x: number, z: number): boolean;
};

export function arrival({ start, bounds, obstacles }: Pick<Level, "start" | "bounds" | "obstacles">, person: PersonId): Point {
  const away = ({ x, z }: Point) => Math.hypot(x - start.x, z - start.z);
  const open: Point[] = [];
  for (let z = bounds.front - 0.4; z > -bounds.back; z -= STEP)
    for (let x = -bounds.x + 1; x < bounds.x - 1; x += STEP)
      if (start.free(x, z) && obstacles.every((one) => Math.hypot(x - one.x, z - one.z) > one.radius + 0.4)) open.push({ x, z });
  open.sort((a, b) => away(a) - away(b));
  const spots: Point[] = [];
  for (const { x, z } of open) {
    if (spots.length === start.spots) break;
    if (spots.every((one) => Math.hypot(x - one.x, (z - one.z) / BEHIND) >= APART)) spots.push({ x, z });
  }
  return spots.length ? spots[person % spots.length] : standable({ bounds, obstacles }, start);
}
