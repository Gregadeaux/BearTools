// The 2026 REBUILT field, simplified. Metres, in WPILib's blue-origin frame: x runs from the blue wall to the
// red wall, y from the blue driver's right to their left. To move the app to a new season, change this file,
// scenarios.ts and _three/field-model.ts. Sizes come from section 5 of the 2026 game manual; the README says what was
// simplified.
import type { Vec } from "./math";

const INCH = 0.0254;
const inch = (value: number) => value * INCH;

export const FIELD = { length: inch(651.2), width: inch(317.7) };
const { length: L, width: W } = FIELD;
const MID = W / 2;

/** An upright box that lines up with the field. */
export type Box = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
export type Solid = Box & { kind: "hub" | "foot" | "upright" };
export type Bump = { x: number; half: number; y0: number; y1: number; height: number };
export type Lane = { name: string; kind: "bump" | "trench"; y: number; half: number };

export const ZONE_DEPTH = inch(158.6);
export const HUB_X = ZONE_DEPTH + inch(23.5);
const HUB_HALF = inch(23.5);
/** Where the hub, bumps and trenches start and end, seen from the blue wall. */
export const BARRIER = { near: HUB_X - HUB_HALF, far: HUB_X + HUB_HALF };
/** Heights of the hub: a box with a slanted top, then a clear funnel, and a net behind it. */
export const HUB_TOPS = { box: inch(50.2), cap: inch(58), funnel: inch(72), net: inch(121) };

/**
 * A beam from the guardrail to a foot next to the bump. The foot is shaped like a roof: low at both ends, high in the
 * middle. The manual's text has the opening and the overall size. The rest is measured in its figures 5-10 and 5-26.
 */
export const TRENCH = {
  opening: inch(50.34),
  foot: { wide: inch(12), low: inch(7.5), high: inch(18.5), flat: inch(10) },
  beam: { low: inch(22.25), high: inch(26.25), deep: inch(4) },
  sign: { wide: inch(11.7), high: inch(40.25) },
};
/**
 * Robots drive over the tower's flat base and under its rungs and braces, which start 27 inches up. So only its two
 * uprights are in the way.
 */
export const TOWER = {
  y: inch(147.47), front: inch(43.5), deep: inch(3.5), thick: inch(1.5), between: inch(32.25), height: inch(72.1),
  /** The part of the alliance wall behind it, which you can't see through. */
  wall: inch(49.25),
};
/** The blue alliance wall: metal up to here, a clear sheet above. */
export const WALL = { solid: inch(36.8), top: inch(78.8) };

const blueSolids: Solid[] = [
  { kind: "hub", x0: BARRIER.near, x1: BARRIER.far, y0: MID - HUB_HALF, y1: MID + HUB_HALF, z0: 0, z1: HUB_TOPS.cap },
  ...[TOWER.y - TOWER.between / 2 - TOWER.thick, TOWER.y + TOWER.between / 2].map((y0): Solid => ({
    kind: "upright", x0: TOWER.front - TOWER.deep, x1: TOWER.front, y0, y1: y0 + TOWER.thick, z0: 0, z1: TOWER.height,
  })),
  // As high as the roof is on average.
  ...[TRENCH.opening, W - TRENCH.opening - TRENCH.foot.wide].map((y0): Solid => ({
    kind: "foot", x0: BARRIER.near, x1: BARRIER.far, y0, y1: y0 + TRENCH.foot.wide, z0: 0, z1: inch(14),
  })),
];

const turnedAround = (box: Solid): Solid => ({ ...box, x0: L - box.x1, x1: L - box.x0, y0: W - box.y1, y1: W - box.y0 });

/** What a robot can bump into. */
export const OBSTACLES: Solid[] = [...blueSolids, ...blueSolids.map(turnedAround)];
/** What hides a robot from a blue driver. The uprights and the beams over the trenches are too thin for that. */
export const BLOCKERS: Box[] = [
  ...OBSTACLES.filter(({ kind }) => kind !== "upright"),
  { x0: -0.05, x1: 0, y0: -5, y1: W + 5, z0: 0, z1: WALL.solid },
  { x0: -0.05, x1: 0, y0: TOWER.y - TOWER.wall / 2, y1: TOWER.y + TOWER.wall / 2, z0: 0, z1: WALL.top },
];

const BUMP_WIDTH = inch(73);
const BUMP_HEIGHT = inch(6.513);
export const BUMPS: Bump[] = [HUB_X, L - HUB_X].flatMap((x) =>
  [MID - HUB_HALF - BUMP_WIDTH, MID + HUB_HALF].map((y0) => ({
    x, half: inch(22.2), y0, y1: y0 + BUMP_WIDTH, height: BUMP_HEIGHT,
  })),
);

/** The four ways past the blue hub, from the blue driver's right to their left. */
export const LANES: Lane[] = [
  { name: "right trench", kind: "trench", y: TRENCH.opening / 2, half: TRENCH.opening / 2 },
  { name: "right bump", kind: "bump", y: MID - HUB_HALF - BUMP_WIDTH / 2, half: BUMP_WIDTH / 2 },
  { name: "left bump", kind: "bump", y: MID + HUB_HALF + BUMP_WIDTH / 2, half: BUMP_WIDTH / 2 },
  { name: "left trench", kind: "trench", y: W - TRENCH.opening / 2, half: TRENCH.opening / 2 },
];

/** Where the blue drivers stand: behind the middle of their 69 inch shelf. The tower sits between 2 and 3. */
export const SHELF = inch(69);
export const STATIONS = [
  { id: "1", y: TOWER.y + TOWER.wall / 2 + SHELF * 1.5 },
  { id: "2", y: TOWER.y + TOWER.wall / 2 + SHELF / 2 },
  { id: "3", y: TOWER.y - TOWER.wall / 2 - SHELF / 2 },
] as const;
export type StationId = (typeof STATIONS)[number]["id"];

/** Height of the carpet or bump, and how steep it is along x. */
export function ground(at: Vec): { height: number; slope: number } {
  for (const bump of BUMPS) {
    const along = at.x - bump.x;
    if (Math.abs(along) >= bump.half || at.y < bump.y0 || at.y > bump.y1) continue;
    const slope = bump.height / bump.half;
    return { height: bump.height - Math.abs(along) * slope, slope: along < 0 ? slope : -slope };
  }
  return { height: 0, slope: 0 };
}
