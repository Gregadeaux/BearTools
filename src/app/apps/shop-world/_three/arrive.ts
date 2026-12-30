// Where people come in. Everyone has a spot of their own, so a team that opens the shop together doesn't stand in one pile.
import type { PersonId } from "../_lib/types";
import type { Level } from "./level";
import { standable, type Point } from "./walk";

/** How far apart the spots are. */
const ACROSS = 3.4;
const DEEP = 3.6;

export type Start = Point & {
  /** This many spots around it are used. */
  spots: number;
  /** Whether a bear may come in here: not on a text or in front of a door. */
  free(x: number, z: number): boolean;
};

export function arrival({ start, bounds, obstacles }: Pick<Level, "start" | "bounds" | "obstacles">, person: PersonId): Point {
  const spots: Point[] = [];
  let row = 0;
  for (let z = bounds.front - 0.4; z > -bounds.back; z -= DEEP) {
    // Every other row stands between the bears in front of it.
    for (let x = -bounds.x + 1 + (row % 2 ? ACROSS / 2 : 0); x < bounds.x - 1; x += ACROSS)
      if (start.free(x, z) && obstacles.every((one) => Math.hypot(x - one.x, z - one.z) > one.radius + 0.4)) spots.push({ x, z });
    row++;
  }
  const away = ({ x, z }: Point) => Math.hypot(x - start.x, z - start.z);
  spots.sort((a, b) => away(a) - away(b));
  const count = Math.min(start.spots, spots.length);
  return count ? spots[person % count] : standable({ bounds, obstacles }, start);
}
