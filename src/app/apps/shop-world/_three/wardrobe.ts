// Everything a bear can wear, as models. The names and colors are in _lib/look.ts; TypeScript complains when the lists differ.
// To add something, add one line: a function that takes a color and gives the model.
// Head things (hats, wigs, glasses) are placed from the middle of the head, which is .66 to each side. The bear looks towards +z.
import {
  BoxGeometry,
  CanvasTexture,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Mesh,
  MeshLambertMaterial,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  type Group,
  type Object3D,
} from "three";
import type { ITEMS, Look, Slot } from "../_lib/look";
import { ball as kitBall, box, font, group, INK, mat, matBothSides, put, rod as kitRod, share, solid, type Axis } from "./kit";

/** Something that turns by itself, like a propeller. */
export type Spin = { part: Object3D; speed: number };
type Make = (color: string, spins: Spin[]) => Group;
type Names<S extends Slot> = Exclude<(typeof ITEMS)[S][number][0], "none">;

const WHITE = "#fff";
const GOLD = "#ffc548";
const RIGHT_ANGLE = Math.PI / 2;
const FULL = Math.PI * 2;

let roundness = 1;
/** Makes things with fewer (or more) corners in their round shapes, for bears far away. */
export function withRoundness<T>(part: number, make: () => T): T {
  roundness = part;
  try {
    return make();
  } finally {
    roundness = 1;
  }
}
const corners = (count: number) => Math.max(6, Math.round(count * roundness));

const ball = (radius: number, color: string, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) =>
  kitBall(radius, color, x, y, z, sx, sy, sz, corners(radius > 0.2 ? 20 : 16));
const rod = (radius: number, length: number, color: string, x = 0, y = 0, z = 0, axis: Axis = "x", segments = 24) =>
  kitRod(radius, length, color, x, y, z, axis, corners(segments));
const cone = (radius: number, height: number, color: string, segments = 24) =>
  solid(
    new ConeGeometry(radius, height, corners(segments)),
    color,
    new ConeGeometry(radius + 0.07, height + 0.17, corners(segments)),
  );
const dome = (radius: number, color: string, down = RIGHT_ANGLE) =>
  solid(
    new SphereGeometry(radius, corners(26), corners(14), 0, FULL, 0, down),
    matBothSides(color),
    new SphereGeometry(radius + 0.045, corners(26), corners(14), 0, FULL, 0, down + 0.04),
    0,
  );
const ring = (radius: number, thick: number, color: string, arc = FULL) =>
  solid(
    new TorusGeometry(radius, thick, corners(10), corners(28), arc),
    color,
    new TorusGeometry(radius, thick + 0.035, corners(10), corners(28), arc),
    0,
  );

type Point = [number, number];
/** A flat shape cut out of a sheet, with a bigger dark one behind it. */
function cutout(points: Point[], color: string, depth = 0.07): Group {
  const shape = (scale: number) => new Shape(points.map(([x, y]) => new Vector2(x * scale, y * scale)));
  const front = solid(new ExtrudeGeometry(shape(1), { depth, bevelEnabled: false }), color, null, 0);
  const back = new Mesh(new ExtrudeGeometry(shape(1.22), { depth: depth * 0.6, bevelEnabled: false }), mat(INK));
  back.position.z = -0.01;
  front.add(back);
  return front;
}
const star = (radius: number): Point[] =>
  Array.from({ length: 10 }, (_, i) => {
    const angle = (i * Math.PI) / 5 + RIGHT_ANGLE;
    const reach = i % 2 ? radius * 0.48 : radius;
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
const heart = (radius: number): Point[] =>
  Array.from({ length: 28 }, (_, i) => {
    const t = (i / 28) * FULL;
    return [
      (radius * 16 * Math.sin(t) ** 3) / 17,
      (radius * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))) / 17,
    ];
  });

const around = (count: number, make: (angle: number, i: number) => Group) =>
  Array.from({ length: count }, (_, i) => make((i * FULL) / count, i));

export const HATS: Record<Names<"hat">, Make> = {
  cap: (c) =>
    group(
      put(dome(0.6, c), 0, 0.3, -0.04, -0.12),
      put(rod(0.42, 0.07, c, 0, 0, 0, "y"), 0, 0.36, 0.6, 0.12),
      ball(0.07, WHITE, 0, 0.9, -0.1),
    ),
  beanie: (c) =>
    group(
      put(dome(0.745, c, 1.12), 0, 0.03, -0.03, -0.2),
      put(ring(0.66, 0.1, WHITE), 0, 0.33, -0.09, RIGHT_ANGLE - 0.2),
      ball(0.17, WHITE, 0, 0.86, -0.2),
    ),
  party: (c) =>
    group(
      put(cone(0.36, 0.85, c), 0, 0.98, 0),
      put(ring(0.25, 0.045, WHITE), 0, 0.83, 0, RIGHT_ANGLE),
      ball(0.13, GOLD, 0, 1.45, 0),
    ),
  top: (c) =>
    group(
      rod(0.62, 0.07, c, 0, 0.56, 0, "y", 30),
      rod(0.4, 0.72, c, 0, 0.94, 0, "y", 30),
      rod(0.415, 0.14, GOLD, 0, 0.7, 0, "y", 30),
    ),
  hard: (c) =>
    group(put(dome(0.62, c), 0, 0.34, 0), rod(0.7, 0.07, c, 0, 0.36, 0.06, "y", 30), box(0.16, 0.12, 1.05, c, 0, 0.86, 0)),
  prop: (c, spins) => {
    const propeller = put(group(box(1, 0.05, 0.17, GOLD), box(0.17, 0.05, 1, "#e4572e")), 0, 1.07, -0.04);
    spins.push({ part: propeller, speed: 7 });
    return group(
      put(dome(0.6, c), 0, 0.3, -0.04),
      put(rod(0.36, 0.07, WHITE, 0, 0, 0, "y"), 0, 0.36, 0.56, 0.1),
      rod(0.05, 0.24, INK, 0, 0.96, -0.04, "y", 10),
      propeller,
    );
  },
  crown: (c) =>
    group(
      rod(0.44, 0.26, c, 0, 0.68, 0, "y", 24),
      ...around(6, (a) => put(cone(0.12, 0.32, c, 8), Math.sin(a) * 0.38, 0.95, Math.cos(a) * 0.38)),
      ...around(6, (a, i) =>
        ball(0.06, ["#e4572e", "#5b9bf0", "#14a07c"][i % 3], Math.sin(a + 0.52) * 0.44, 0.68, Math.cos(a + 0.52) * 0.44),
      ),
    ),
  wizard: (c) =>
    group(
      rod(0.72, 0.06, c, 0, 0.54, 0, "y", 30),
      put(cone(0.44, 1.25, c), 0, 1.16, -0.05, -0.1),
      put(cutout(star(0.16), GOLD), 0, 0.92, 0.34, -0.3),
    ),
  chef: () =>
    group(
      rod(0.42, 0.4, WHITE, 0, 0.72, 0, "y", 24),
      ball(0.32, WHITE, -0.24, 1.1, 0.05),
      ball(0.32, WHITE, 0.24, 1.1, 0.05),
      ball(0.34, WHITE, 0, 1.2, -0.12),
      ball(0.3, WHITE, 0, 1.12, 0.22),
    ),
  cone: () =>
    group(
      box(0.95, 0.08, 0.95, "#f26b21", 0, 0.56, 0),
      put(cone(0.38, 1, "#f26b21"), 0, 1.08, 0),
      rod(0.25, 0.17, WHITE, 0, 1.02, 0, "y"),
    ),
  flower: (c) =>
    put(
      group(
        ...Array.from({ length: 7 }, (_, i) =>
          ball(0.13, c, Math.sin(i * 0.898) * 0.22, Math.cos(i * 0.898) * 0.22, 0, 1, 1, 0.6),
        ),
        ball(0.13, GOLD, 0, 0, 0.06),
      ),
      0.3, 0.62, 0.3, -0.35, 0.35,
    ),
};

/** The cap of hair every wig starts from. */
const hair = (c: string) => put(dome(0.735, c, 1.52), 0, 0.01, -0.02, -0.47);

export const WIGS: Record<Names<"wig">, Make> = {
  bob: (c) =>
    group(
      hair(c),
      ball(0.36, c, -0.6, -0.18, -0.12, 0.75, 1.35, 1.1),
      ball(0.36, c, 0.6, -0.18, -0.12, 0.75, 1.35, 1.1),
      ball(0.55, c, 0, -0.16, -0.36, 1.05, 1, 0.75),
    ),
  long: (c) =>
    group(
      hair(c),
      ball(0.6, c, 0, -0.5, -0.42, 1.1, 1.5, 0.6),
      ball(0.22, c, -0.68, -0.45, 0.02, 0.8, 2.7, 1),
      ball(0.22, c, 0.68, -0.45, 0.02, 0.8, 2.7, 1),
    ),
  pig: (c) =>
    group(
      hair(c),
      ...[-1, 1].flatMap((side) => [
        ball(0.12, GOLD, side * 0.8, 0.06, -0.12),
        ball(0.27, c, side * 1.03, -0.1, -0.12, 0.95, 1.2, 0.95),
        ball(0.2, c, side * 1.13, -0.47, -0.12, 0.9, 1.3, 0.9),
      ]),
    ),
  spike: (c) => {
    const spikes = [
      [0, 0.78, 0.16, 0.35, 0], [-0.3, 0.7, 0.1, 0.3, 0.5], [0.3, 0.7, 0.1, 0.3, -0.5], [0, 0.82, -0.18, -0.25, 0],
      [-0.34, 0.66, -0.24, -0.4, 0.65], [0.34, 0.66, -0.24, -0.4, -0.65], [0, 0.58, -0.52, -1, 0],
    ];
    return group(hair(c), ...spikes.map(([x, y, z, turnX, turnZ]) => put(cone(0.2, 0.58, c, 12), x, y, z, turnX, 0, turnZ)));
  },
  mop: (c) =>
    group(
      hair(c),
      ...[-0.42, -0.14, 0.14, 0.42].map((x) => ball(0.2, c, x, 0.4, 0.47 - Math.abs(x) * 0.25, 0.95, 1.05, 0.8)),
      ball(0.3, c, -0.2, 0.68, 0),
      ball(0.3, c, 0.22, 0.68, -0.05),
      ball(0.3, c, 0, 0.62, -0.3),
    ),
  pony: (c) =>
    group(
      hair(c),
      ball(0.13, GOLD, 0, 0.46, -0.72),
      ball(0.27, c, 0, 0.36, -0.96, 0.9, 1.1, 1),
      ball(0.24, c, 0, -0.02, -1.08, 0.85, 1.35, 0.9),
      ball(0.15, c, 0, -0.42, -1.05, 0.8, 1.5, 0.8),
    ),
  swirl: (c) =>
    group(
      hair(c),
      ball(0.42, c, 0, 0.72, -0.05, 1, 0.62, 1),
      ball(0.32, c, 0.02, 1.02, -0.05, 1, 0.65, 1),
      ball(0.21, c, 0, 1.27, -0.05, 1, 0.75, 1),
      put(cone(0.1, 0.26, c, 12), 0.03, 1.48, -0.05, 0, 0, -0.35),
    ),
};

/** The see-through front of the safety glasses. */
const clear = share(new MeshLambertMaterial({ color: "#dff3ff", transparent: true, opacity: 0.55 }));
/** The sides of a pair of glasses. */
const sides = (c: string) => [-0.7, 0.7].map((x) => box(0.05, 0.06, 0.66, c, x, 0.13, 0.3));
const frames = (c: string, ...parts: Object3D[]) => group(put(group(...parts), 0, 0.12, 0.68), ...sides(c));

export const GLASSES: Record<Names<"glasses">, Make> = {
  round: (c) =>
    frames(c, put(ring(0.19, 0.035, c), -0.25, 0, 0), put(ring(0.19, 0.035, c), 0.25, 0, 0), box(0.12, 0.05, 0.05, c)),
  square: (c) =>
    frames(
      c,
      ...[-0.25, 0.25].flatMap((x) => [
        box(0.4, 0.06, 0.06, c, x, 0.16, 0),
        box(0.4, 0.06, 0.06, c, x, -0.16, 0),
        box(0.06, 0.36, 0.06, c, x - 0.18, 0, 0),
        box(0.06, 0.36, 0.06, c, x + 0.18, 0, 0),
      ]),
    ),
  shades: (c) =>
    frames(c, box(0.42, 0.3, 0.07, INK, -0.25, 0, 0), box(0.42, 0.3, 0.07, INK, 0.25, 0, 0), box(1, 0.08, 0.09, c, 0, 0.15, 0)),
  star: (c) =>
    frames(c, put(cutout(star(0.27), c), -0.27, 0, 0), put(cutout(star(0.27), c), 0.27, 0, 0), box(0.14, 0.05, 0.05, c)),
  heart: (c) =>
    frames(c, put(cutout(heart(0.23), c), -0.27, 0, 0), put(cutout(heart(0.23), c), 0.27, 0, 0), box(0.14, 0.05, 0.05, c)),
  safety: (c) =>
    frames(
      c,
      new Mesh(new BoxGeometry(1.06, 0.36, 0.05), clear),
      box(1.12, 0.07, 0.09, c, 0, 0.2, 0),
      box(0.07, 0.3, 0.09, c, -0.55, 0.04, 0),
      box(0.07, 0.3, 0.09, c, 0.55, 0.04, 0),
    ),
  goggles: (c) =>
    put(
      group(
        ...[-0.27, 0.27].flatMap((x) => [rod(0.25, 0.16, c, x, 0, 0.02, "z"), rod(0.18, 0.18, "#9fd8ff", x, 0, 0.04, "z")]),
        put(ring(0.7, 0.05, INK), 0, 0, -0.66, RIGHT_ANGLE),
      ),
      0, 0.12, 0.68,
    ),
};

/** `on` says what it moves with. */
export const EXTRAS: Record<Names<"extra">, { on: "head" | "body"; make: Make }> = {
  bow: {
    on: "body",
    make: (c) =>
      group(
        put(cone(0.19, 0.32, c, 14), -0.19, 1.56, 0.62, 0, 0, -RIGHT_ANGLE),
        put(cone(0.19, 0.32, c, 14), 0.19, 1.56, 0.62, 0, 0, RIGHT_ANGLE),
        ball(0.1, c, 0, 1.56, 0.66),
      ),
  },
  scarf: {
    on: "body",
    make: (c) =>
      group(
        put(ring(0.5, 0.15, c), 0, 1.57, 0.02, RIGHT_ANGLE),
        put(box(0.26, 0.75, 0.1, c), 0.24, 1.2, 0.66, -0.12),
        put(box(0.27, 0.1, 0.11, WHITE), 0.24, 0.98, 0.69, -0.12),
      ),
  },
  cape: {
    on: "body",
    make: (c) => {
      const cloth = new CylinderGeometry(0.5, 1.08, 1.4, 20, 1, true, Math.PI * 0.6, Math.PI * 0.8);
      return group(
        put(solid(cloth, matBothSides(c), null), 0, 0.98, -0.08),
        put(ring(0.5, 0.06, GOLD), 0, 1.62, 0.02, RIGHT_ANGLE),
      );
    },
  },
  pack: {
    on: "body",
    make: (c) =>
      group(
        box(0.86, 0.92, 0.42, c, 0, 1.15, -0.82),
        box(0.6, 0.38, 0.14, WHITE, 0, 0.98, -1.1),
        box(0.12, 0.62, 0.08, c, -0.36, 1.32, 0.54),
        box(0.12, 0.62, 0.08, c, 0.36, 1.32, 0.54),
      ),
  },
  belt: {
    on: "body",
    make: (c) =>
      group(
        put(ring(0.68, 0.09, c), 0, 0.78, 0, RIGHT_ANGLE),
        box(0.26, 0.3, 0.16, c, 0.52, 0.7, 0.5),
        box(0.22, 0.17, 0.08, GOLD, 0, 0.78, 0.74),
        box(0.09, 0.42, 0.08, "#b9c4cf", 0.52, 0.95, 0.5),
        box(0.26, 0.1, 0.1, INK, 0.52, 1.16, 0.5),
      ),
  },
  badge: {
    on: "body",
    make: (c) =>
      group(
        put(box(0.05, 0.62, 0.04, c), -0.14, 1.36, 0.67, -0.05, 0, 0.24),
        put(box(0.05, 0.62, 0.04, c), 0.14, 1.36, 0.67, -0.05, 0, -0.24),
        box(0.36, 0.44, 0.05, WHITE, 0, 0.92, 0.7),
        box(0.36, 0.13, 0.07, c, 0, 1.06, 0.7),
      ),
  },
  phones: {
    on: "head",
    make: (c) => group(ring(0.82, 0.06, c, Math.PI), rod(0.24, 0.17, c, -0.78, 0, 0), rod(0.24, 0.17, c, 0.78, 0, 0)),
  },
  tache: {
    on: "head",
    make: (c) =>
      group(
        ball(0.15, c, -0.13, -0.17, 0.75, 1.25, 0.6, 0.55),
        ball(0.15, c, 0.13, -0.17, 0.75, 1.25, 0.6, 0.55),
        ball(0.08, c, -0.32, -0.12, 0.7),
        ball(0.08, c, 0.32, -0.12, 0.7),
      ),
  },
};

type Print = (pen: CanvasRenderingContext2D, width: number, height: number) => void;
/** The front and the back of the shirt, as parts of its width. */
const FRONT_AND_BACK = [0.25, 0.75];

const PRINTS: Record<Exclude<Look["shirt"], "plain">, Print> = {
  num: (pen, w, h) => {
    pen.font = font(800, 104);
    pen.textAlign = "center";
    for (const x of FRONT_AND_BACK) pen.fillText("930", w * x, h * 0.57);
  },
  stripe: (pen, w, h) => {
    for (let y = 0; y < h; y += 46) pen.fillRect(0, y, w, 21);
  },
  dot: (pen, w) => {
    for (let row = 0; row < 9; row++)
      for (let i = 0; i < 16; i++) {
        pen.beginPath();
        pen.arc(((i + (row % 2) / 2) * w) / 16, row * 32 + 10, 9, 0, FULL);
        pen.fill();
      }
  },
  star: (pen, w, h) => {
    for (const x of FRONT_AND_BACK) {
      pen.beginPath();
      for (const [px, py] of star(62)) pen.lineTo(w * x + px, h * 0.44 - py);
      pen.fill();
    }
  },
  bolt: (pen, w, h) => {
    for (const x of FRONT_AND_BACK) {
      pen.beginPath();
      for (const [px, py] of [[14, -66], [-40, 10], [-6, 10], [-18, 64], [40, -16], [6, -16]])
        pen.lineTo(w * x + px, h * 0.45 + py);
      pen.fill();
    }
  },
  team: (pen, w, h) => pen.fillRect(w * 0.25, 0, w * 0.5, h),
};

const cloths = new Map<string, MeshLambertMaterial>();

/** The material of a shirt with something printed on it. */
export function cloth(shirt: Exclude<Look["shirt"], "plain">, color: string): MeshLambertMaterial {
  const key = `${shirt} ${color}`;
  let material = cloths.get(key);
  if (material) return material;
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 256;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = color;
    pen.fillRect(0, 0, canvas.width, canvas.height);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    pen.fillStyle = r * 0.3 + g * 0.59 + b * 0.11 > 150 ? "#14253b" : WHITE;
    PRINTS[shirt](pen, canvas.width, canvas.height);
  }
  material = share(new MeshLambertMaterial({ map: new CanvasTexture(canvas) }));
  cloths.set(key, material);
  return material;
}
