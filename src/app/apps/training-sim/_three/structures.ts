// The big things on the field: hub, trench, bump and tower. All are built for the blue end, and _three/field-model.ts turns
// a second set around for the red one.
import { CylinderGeometry, DoubleSide, ExtrudeGeometry, Group, Shape, type Material, type Mesh } from "three";
import { BARRIER, FIELD, HUB_TOPS, HUB_X, TOWER, TRENCH, type Bump } from "../_lib/field";
import { makeRandom } from "../_lib/math";
import {
  block, COLORS, faceted, face, filled, paint, place, rod, roller, sign, solid, type Alliance,
} from "./kit";

const INCH = 0.0254;
const DEEP = BARRIER.far - BARRIER.near;
const HALF = DEEP / 2;

/** One of each for a whole alliance, so that its parts can be joined. */
export const paints = (alliance: Alliance) => ({
  color: paint(COLORS[alliance]),
  metal: paint(COLORS.metal, { shine: 30 }),
  dark: paint(COLORS.dark),
  black: paint(COLORS.black, { shine: 15 }),
  art: paint("#3d7d92"),
});
type Paints = ReturnType<typeof paints>;

/** Looks like a vision target. It is not a real one. */
function tag(seed: number): Mesh {
  return sign(0.27, 0.27, (pen, w) => {
    const random = makeRandom(seed * 31);
    const cell = w / 10;
    pen.fillStyle = "#ffffff";
    pen.fillRect(0, 0, w, w);
    pen.fillStyle = "#111111";
    pen.fillRect(cell, cell, 8 * cell, 8 * cell);
    pen.fillStyle = "#ffffff";
    for (let i = 0; i < 36; i++) {
      if (random() > 0.5) pen.fillRect((2 + (i % 6)) * cell, (2 + Math.floor(i / 6)) * cell, cell + 0.5, cell + 0.5);
    }
  });
}

export function hub({ color, metal, dark, black, art }: Paints): Group {
  const group = new Group();
  const { box, cap, funnel, net } = HUB_TOPS;

  // Closed at the sides. In front and behind it is a frame with the way down for the balls inside.
  group.add(place(block(DEEP - 0.16, DEEP - 0.04, box, dark), 0, 0, box / 2));
  for (const side of [1, -1]) {
    group.add(place(block(DEEP, 0.02, box, black), 0, side * (HALF - 0.01), box / 2));
    group.add(place(block(40 * INCH, 0.006, 24.5 * INCH, art), 0, side * HALF, 23 * INCH));
    group.add(place(block(0.02, DEEP, 13 * INCH, black), side * (HALF - 0.01), 0, box - 6.5 * INCH));
    for (const y of [1, -1]) group.add(place(block(0.05, 0.05, box, metal), side * (HALF - 0.025), y * (HALF - 0.025), box / 2));
    for (const z of [0.03, 14 * INCH, 26 * INCH]) group.add(place(block(0.04, DEEP, 0.04, metal), side * (HALF - 0.02), 0, z));
  }
  for (let i = 0; i < 4; i++) {
    const turn = (i * Math.PI) / 2;
    const [x, y] = [Math.cos(turn), Math.sin(turn)];
    const out = HALF + 0.005;
    for (const [aside, seed] of [[0, 1], [14 * INCH, 2]]) {
      group.add(face(place(tag(i * 2 + seed), x * out - y * aside, y * out + x * aside, 44.25 * INCH), turn));
    }
  }

  const slant = solid(faceted(new CylinderGeometry(0.53 * Math.SQRT2, HALF * Math.SQRT2, cap - box, 4)), metal);
  group.add(face(place(slant, 0, 0, (box + cap) / 2), Math.PI / 4));
  group.add(place(block(1.02, 1.02, 0.01, color), 0, 0, cap));
  const clear = paint(COLORS.plastic, { opacity: 0.3, shine: 60 });
  clear.side = DoubleSide;
  const cone = new CylinderGeometry(24.1 * INCH, 12.6 * INCH, funnel - cap, 6, 1, true);
  group.add(face(place(solid(faceted(cone), clear), 0, 0, (funnel + cap) / 2), Math.PI / 2));

  const back = HALF + 10.7 * INCH;
  const wide = 29.5 * INCH;
  const low = 66 * INCH;
  group.add(place(block(0.01, 2 * wide, net - low, paint(COLORS.black, { opacity: 0.55 })), back, 0, (net + low) / 2));
  for (const y of [wide, -wide]) {
    group.add(rod([4.5 * INCH, y, 52 * INCH], [back, y, net], 0.018, metal));
    group.add(rod([back, y, low], [back, y, net], 0.018, metal));
    group.add(rod([10.5 * INCH, y, low], [back, y, low], 0.018, metal));
  }
  for (const z of [low, net]) group.add(rod([back, -wide, z], [back, wide, z], 0.018, metal));
  return place(group, HUB_X, FIELD.width / 2);
}

/** On your right, or on your left. */
export function trench(onLeft: boolean, { color, metal }: Paints): Group {
  const group = new Group();
  const { opening, foot, beam, sign: plate } = TRENCH;
  /** A box by how far it is from the guardrail. */
  const box = (from: number, to: number, deep: number, z0: number, z1: number, material: Material) => filled({
    x0: HUB_X - deep / 2, x1: HUB_X + deep / 2, z0, z1,
    y0: onLeft ? FIELD.width - to : from, y1: onLeft ? FIELD.width - from : to,
  }, material);

  const roof = new Shape()
    .moveTo(-HALF, 0).lineTo(HALF, 0).lineTo(HALF, foot.low).lineTo(foot.flat / 2, foot.high)
    .lineTo(-foot.flat / 2, foot.high).lineTo(-HALF, foot.low);
  const wedge = solid(new ExtrudeGeometry(roof, { depth: foot.wide, bevelEnabled: false }), color);
  group.add(place(wedge, HUB_X, onLeft ? FIELD.width - opening : opening + foot.wide));
  group.add(box(opening + 0.01, opening + foot.wide - 0.01, 7 * INCH, foot.high, 29 * INCH, metal));

  // The beam lies on top of the guardrail and ends in a fork around that metal box.
  group.add(box(-0.084, opening + 0.01, beam.deep, beam.low, beam.high, color));
  group.add(box(opening, opening + foot.wide, 11 * INCH, beam.low, beam.high, color));
  group.add(box((opening - plate.wide) / 2, (opening + plate.wide) / 2, 2.5 * INCH, beam.high, plate.high, metal));
  for (const side of [1, -1]) {
    const y = onLeft ? FIELD.width - opening / 2 : opening / 2;
    const target = tag(side + (onLeft ? 20 : 10));
    group.add(face(place(target, HUB_X + side * 1.35 * INCH, y, 35 * INCH), side > 0 ? 0 : Math.PI));
  }
  return group;
}

export function bump({ x, half, y0, y1, height }: Bump, { color }: Paints): Mesh {
  const ridge = new Shape().moveTo(-half, 0).lineTo(half, 0).lineTo(0, height);
  return place(solid(new ExtrudeGeometry(ridge, { depth: y1 - y0, bevelEnabled: false }), color), x, y1);
}

export function tower({ color, metal, black }: Paints): Group {
  const group = new Group();
  const { y, front, deep, thick, between, height } = TOWER;
  const middle = front - deep / 2;
  const half = (39 * INCH) / 2;
  group.add(filled({ x0: 0, x1: 45.18 * INCH, y0: y - half, y1: y + half, z0: 0, z1: 0.007 }, black));
  for (const rung of [27, 45, 63]) {
    group.add(place(roller(0.83 * INCH, between + 2 * (thick + 5.875 * INCH), color), middle, y, rung * INCH));
  }
  for (const side of [1, -1]) {
    const at = y + (side * (between + thick)) / 2;
    group.add(place(block(deep, thick, height, color), middle, at, height / 2));
    group.add(place(block(middle, 0.03, 0.06, metal), middle / 2, at, 36 * INCH));
  }
  return group;
}
