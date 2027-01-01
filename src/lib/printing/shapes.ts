import type { Point, Profile } from "./solid";

const DEG = Math.PI / 180;
const HEX_CORNER = 1 / Math.cos(30 * DEG);

/** `hex` is a plain hex. `star` is the universal hex. */
export type BoreShape = "circle" | "hex" | "star";
export const STAR_POINTS = [12, 18, 24] as const;
export type StarPoints = (typeof STAR_POINTS)[number];

/** A hole for a shaft or screw. Lengths are in mm, and hex sizes are across the flats. */
export type Bore = {
  boreShape: BoreShape;
  /** How many points the universal hex has. Ignored for the other shapes. */
  points: StarPoints;
  /** The size of the shaft or screw. */
  bore: number;
  /** Added to `bore`, because printed holes come out small. */
  clearance: number;
};

/**
 * An outline seen from the top, centred on the origin. `points` 0 is a circle
 * of radius `inradius`. Otherwise it is points/6 identical hexes, each turned a
 * little further, merged into one: 6 is a plain hex, 12 and up is the universal
 * hex star. The middle of a flat (or a valley of the star) always faces +x.
 */
export type Outline = { points: number; inradius: number };

export function boreOutline({ boreShape, points, bore, clearance }: Bore): Outline {
  return {
    points: boreShape === "star" ? points : boreShape === "hex" ? 6 : 0,
    inradius: (bore + clearance) / 2,
  };
}

/** Distance from the centre to the outline in the direction `degrees`. */
export function radiusAt({ points, inradius }: Outline, degrees: number) {
  if (points === 0) return inradius;
  const step = 360 / points;
  const turn = ((degrees % step) + step) % step;
  const fromTip = Math.abs(turn - step / 2);
  return inradius / Math.cos((30 - fromTip) * DEG);
}

/** Distance from the centre to the farthest point of the outline. */
export function circumradius({ points, inradius }: Outline) {
  return points === 0 ? inradius : inradius * HEX_CORNER;
}

export function pointAt(outline: Outline, degrees: number): Point {
  const radius = radiusAt(outline, degrees);
  return {
    x: radius * Math.cos(degrees * DEG),
    y: radius * Math.sin(degrees * DEG),
  };
}

export function outlineProfile(outline: Outline): Profile {
  const { points, inradius } = outline;
  if (points === 0) return { radius: inradius };
  const step = 360 / points;
  // A plain hex only has tips. A star also has a valley between each two.
  const angles =
    points === 6
      ? Array.from({ length: 6 }, (_, i) => (i + 0.5) * step)
      : Array.from({ length: points * 2 }, (_, i) => (i * step) / 2);
  return { edges: angles.map((angle) => ({ from: pointAt(outline, angle) })) };
}
