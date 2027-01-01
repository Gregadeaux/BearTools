/*
 * The one description of a part that the STL and STEP writers, the previews and
 * the nesting all work from. Lengths are in mm, and parts stand on z = 0.
 */

export type Point = { x: number; y: number };

/** A round edge. `ccw` is the way it turns while going around the profile. */
export type Arc = { x: number; y: number; r: number; ccw: boolean };

/** One side of a closed outline. It ends where the next one starts. */
export type Edge = { from: Point; arc?: Arc };

/** A closed outline around the origin: a circle, or edges going counter-clockwise. */
export type Profile = { radius: number } | { edges: Edge[] };

export type Ring = { profile: Profile; z: number };

/** Text or a picture cut into a flat face. Every loop goes counter-clockwise. */
export type Engraving = {
  /** It is cut into the face between this ring and the next. */
  ring: number;
  depth: number;
  shapes: { outline: Point[]; islands: Point[][] }[];
};

/** Round holes straight through, away from the middle. */
export type ThroughHoles = {
  /** They come out on top in the flat face between this ring and the next. */
  ring: number;
  radius: number;
  centres: Point[];
};

/**
 * A part with a hole through the middle. `rings` goes around the wall once:
 * from the hole's bottom edge out, up the outside, in, and back down the hole.
 * Two neighbours with the same z are joined by a flat face, two with the very
 * same profile object by an upright one, and two different circles by a cone.
 */
export type Solid = {
  rings: Ring[];
  engraving?: Engraving;
  /** They start in the bottom face, so `rings` must begin with a flat one. */
  through?: ThroughHoles;
  /** The space it needs on the bed. `r` is a circle's radius, or a hex's across the flats. */
  footprint: { hex: boolean; r: number };
  height: number;
};

/** A solid and where its centre goes on the bed. */
export type Placed = { solid: Solid; x: number; y: number };

export const isCircle = (profile: Profile): profile is { radius: number } => "radius" in profile;

/** Distance from the centre to the farthest corner. */
export function reach(profile: Profile) {
  return isCircle(profile)
    ? profile.radius
    : Math.max(...profile.edges.map(({ from }) => Math.hypot(from.x, from.y)));
}

const FULL = 2 * Math.PI;

/** Where an arc starts and how far it turns, in radians. Negative is clockwise. */
export function arcSpan(arc: Arc, from: Point, to: Point) {
  const start = Math.atan2(from.y - arc.y, from.x - arc.x);
  const end = Math.atan2(to.y - arc.y, to.x - arc.x);
  const turn = (((arc.ccw ? end - start : start - end) % FULL) + FULL) % FULL;
  return { start, turn: arc.ccw ? turn : -turn };
}

/** How far a flat facet may sit from the true curve. */
const TOLERANCE = 0.01;

/** The profile as corners, counter-clockwise. Circles get `sides` of them. */
export function corners(profile: Profile, sides: number): Point[] {
  if (isCircle(profile)) {
    return Array.from({ length: sides }, (_, i) => ({
      x: profile.radius * Math.cos((i * FULL) / sides),
      y: profile.radius * Math.sin((i * FULL) / sides),
    }));
  }
  const { edges } = profile;
  return edges.flatMap(({ from, arc }, i) => {
    if (!arc) return [from];
    const { start, turn } = arcSpan(arc, from, edges[(i + 1) % edges.length].from);
    const steps = Math.max(1, Math.ceil(Math.abs(turn) / (2 * Math.acos(1 - TOLERANCE / arc.r))));
    return Array.from({ length: steps }, (_, k) =>
      k === 0
        ? from
        : {
            x: arc.x + arc.r * Math.cos(start + (turn * k) / steps),
            y: arc.y + arc.r * Math.sin(start + (turn * k) / steps),
          },
    );
  });
}
