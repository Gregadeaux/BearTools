import { contains, distanceTo } from "../_lib/exact";
import { arcOf, flatten, type Loop, type Point, type Shape } from "../_lib/shape";

/** Turns outlines into SVG. Drawings have y going up and SVG has it going down, so `top` flips them. */

const round = (value: number) => Number(value.toFixed(2));

export function pathOf(loop: Loop, top: number, closed = true): string {
  const parts = [`M${round(loop[0].x)} ${round(top - loop[0].y)}`];
  const count = closed ? loop.length : loop.length - 1;
  for (let i = 0; i < count; i++) {
    const a = loop[i];
    const b = loop[(i + 1) % loop.length];
    const end = `${round(b.x)} ${round(top - b.y)}`;
    if (!a.bulge) parts.push(`L${end}`);
    else {
      const { r, sweep } = arcOf(a, b, a.bulge);
      parts.push(`A${round(r)} ${round(r)} 0 ${Math.abs(sweep) > Math.PI ? 1 : 0} ${sweep > 0 ? 0 : 1} ${end}`);
    }
  }
  return parts.join("") + (closed ? "Z" : "");
}

export const shapePath = ({ outer, holes }: Shape, top: number) =>
  [outer, ...holes].map((loop) => pathOf(loop, top)).join("");

/** The roomiest spot in a part, for its number, and how much room there is around it. */
export function labelSpot({ outer, holes }: Shape): Point & { room: number } {
  const rings = [outer, ...holes].map((loop) => Float64Array.from(flatten(loop, 0.5).flatMap(({ x, y }) => [x, y])));
  const xs = outer.map(({ x }) => x);
  const ys = outer.map(({ y }) => y);
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let best = { x: (left + right) / 2, y: (low + high) / 2, room: 0 };
  const STEPS = 14;
  for (let i = 1; i < STEPS; i++) {
    for (let j = 1; j < STEPS; j++) {
      const [x, y] = [left + ((right - left) * i) / STEPS, low + ((high - low) * j) / STEPS];
      if (!contains(rings[0], x, y) || rings.slice(1).some((ring) => contains(ring, x, y))) continue;
      const room = Math.min(...rings.map((ring) => distanceTo(ring, x, y)));
      if (room > best.room + 0.01) best = { x, y, room };
    }
  }
  return best;
}
