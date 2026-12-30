// Where people stand who are looking at something: in the circle of a subsystem, at a side room, or in front of an idea.
import { family as makeFamily, type Family } from "../_lib/ideas";
import type { Place, ShopData } from "../_lib/types";
import type { Point } from "./walk";

export type Gathering = {
  /**
   * Where the first one stands, the second one, and so on. Whoever is there stays put when others come and go,
   * so the best places are first, and a crowd fills the space between and behind them.
   */
  places: Point[];
  /** What they look at, and how far they tilt their head up for it, in radians. */
  face: Point;
  up: number;
  /** Names go on their backs, because above their heads they would cover the pictures. */
  lowTags: boolean;
};

/** Finds out what someone at `place` looks at, seen from the place that is shown. */
export function gazes(data: ShopData, shown: Place): (place: Place) => string | null {
  let family: Family | null = null;
  const areas = new Set(data.areas.map(({ id }) => id));
  const pieces = new Map(data.pieces.map((piece) => [piece.id, piece]));
  return (place) => {
    const [kind, id] = place.split(":");
    const piece = kind === "idea" ? pieces.get(Number(id)) : undefined;
    if (shown === "hub") {
      if (place === "dressing" || place === "bench") return place;
      const area = kind === "area" ? Number(id) : piece?.areaId;
      return area !== undefined && areas.has(area) ? `area:${area}` : null;
    }
    if (!piece || shown !== `area:${piece.areaId}`) return null;
    family ??= makeFamily(data.pieces);
    return `idea:${family.root(piece).id}`;
  };
}

/** How good a place is. The lowest cost goes first. */
export type Worth = {
  cost: number;
  /** 0: in nobody's way. 1: farther off than you would like. 2: covers something, or is so far off that it looks like they are at something else. */
  tier: 0 | 1 | 2;
};

/** More people than this at one thing aren't drawn. */
const MOST = 80;
const STEP = 0.3;
/** The first ones get room, and then it gets tighter before anyone covers something. `deep`: how much more room behind each other. */
const ROUNDS = [
  { tier: 0, apart: 2.1, deep: 1.6, most: 6 },
  { tier: 0, apart: 1.6, deep: 1.25, most: MOST },
  { tier: 1, apart: 1.6, deep: 1.25, most: MOST },
  { tier: 1, apart: 1.25, deep: 1.1, most: MOST },
  { tier: 2, apart: 1.6, deep: 1.25, most: MOST },
  { tier: 2, apart: 1.1, deep: 1, most: MOST },
];

/** Picks places around a point, up to `reach` away from it. */
export function gather(around: Point, reach: number, worth: (x: number, z: number) => Worth | null): Point[] {
  const options: (Point & Worth)[] = [];
  const steps = Math.ceil(reach / STEP);
  for (let i = -steps; i <= steps; i++)
    for (let j = -steps; j <= steps; j++) {
      const [x, z] = [around.x + i * STEP, around.z + j * STEP];
      const found = worth(x, z);
      if (found) options.push({ x, z, ...found });
    }
  options.sort((a, b) => a.cost - b.cost);
  const places: Point[] = [];
  for (const { tier, apart, deep, most } of ROUNDS)
    for (const { x, z, tier: its } of options) {
      if (places.length >= most) break;
      if (its <= tier && places.every((one) => Math.hypot(x - one.x, (z - one.z) / deep) >= apart)) places.push({ x, z });
    }
  return places;
}

/** A thing that should stay in sight: how wide it is to each side, and from which height up it matters. */
export type Sight = { x: number; z: number; half: number; from: number };
const BEAR = { half: 0.95, height: 3.1 };

/** Whether a bear here stands in front of it, for a camera that looks down this steeply from `yaw`. `slope`: how much sight lines fall per step. */
export function covers(x: number, z: number, sight: Sight, slope: number, yaw: number): boolean {
  const behind = z - sight.z;
  return (
    behind > 0 && BEAR.height - behind * slope > sight.from &&
    Math.abs(x - behind * Math.tan(yaw) - sight.x) < sight.half + BEAR.half
  );
}
