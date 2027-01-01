import { PRINTERS } from "./printers";
import { formatLength, type Unit } from "./units";

export type OuterShape = "circle" | "hex";
export type BoreShape = "circle" | "star";
export const STAR_POINTS = [12, 18, 24] as const;
export type StarPoints = (typeof STAR_POINTS)[number];

/** Every length is in millimetres. Hex sizes are across the flats. */
export type Spacer = {
  outerShape: OuterShape;
  outer: number;
  boreShape: BoreShape;
  /** How many points the universal hex bore has. Ignored for a round bore. */
  points: StarPoints;
  /** The size of the shaft or screw. */
  bore: number;
  /** Added to `bore`, because printed holes come out small. */
  clearance: number;
  length: number;
};

export type Point = { x: number; y: number };

export const DEFAULT_SPACER: Spacer = {
  outerShape: "circle",
  outer: 19.05,
  boreShape: "star",
  points: 18,
  bore: 12.7,
  clearance: 0.2,
  length: 12.7,
};

const DEG = Math.PI / 180;
const HEX_CORNER = 1 / Math.cos(30 * DEG);

/**
 * An outline seen from the top, centred on the origin. `points` 0 is a circle
 * of radius `inradius`. Otherwise it is points/6 identical hexes, each turned a
 * little further, merged into one: 6 is a plain hex, 12 and up is the universal
 * hex star. The middle of a flat (or a valley of the star) always faces +x.
 */
export type Outline = { points: number; inradius: number };

export function outerOutline(spacer: Spacer): Outline {
  return {
    points: spacer.outerShape === "hex" ? 6 : 0,
    inradius: spacer.outer / 2,
  };
}

export function boreOutline(spacer: Spacer): Outline {
  return {
    points: spacer.boreShape === "star" ? spacer.points : 0,
    inradius: (spacer.bore + spacer.clearance) / 2,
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

/** Directions of the outline's corners, counter-clockwise. Empty for a circle. */
export function cornerAngles({ points }: Outline): number[] {
  if (points === 0) return [];
  const step = 360 / points;
  // A plain hex only has tips. A star also has a valley between each two.
  return points === 6
    ? Array.from({ length: 6 }, (_, i) => (i + 0.5) * step)
    : Array.from({ length: points * 2 }, (_, i) => (i * step) / 2);
}

export function pointAt(outline: Outline, degrees: number): Point {
  const radius = radiusAt(outline, degrees);
  return {
    x: radius * Math.cos(degrees * DEG),
    y: radius * Math.sin(degrees * DEG),
  };
}

export type Wall = { thickness: number; from: Point; to: Point };

/** The thinnest place in the wall. Negative when the hole breaks through. */
export function thinnestWall(spacer: Spacer): Wall {
  const outer = outerOutline(spacer);
  const bore = boreOutline(spacer);
  const from = pointAt(bore, bore.points ? 180 / bore.points : 0);
  if (outer.points) {
    // Straight across to the flat that faces +x.
    return {
      thickness: outer.inradius - from.x,
      from,
      to: { x: outer.inradius, y: from.y },
    };
  }
  const radius = circumradius(bore);
  const scale = radius > 0 ? outer.inradius / radius : 0;
  return {
    thickness: outer.inradius - radius,
    from,
    to: { x: from.x * scale, y: from.y * scale },
  };
}

export type Issue = { level: "error" | "warning"; text: string };

/** One line of plastic from a 0.4 mm nozzle. Walls are judged in lines. */
const LINE = 0.4;

/** What is wrong with these sizes. An error means the part can't be made. */
export function checkSpacer(spacer: Spacer, unit: Unit): Issue[] {
  const { outer, bore, clearance, length } = spacer;
  const show = (mm: number) => formatLength(mm, unit);
  const issues: Issue[] = [];
  const error = (text: string) => issues.push({ level: "error", text });
  const warn = (text: string) => issues.push({ level: "warning", text });

  if (![outer, bore, clearance, length].every(Number.isFinite)) {
    error("Fill in every size with a number.");
    return issues;
  }
  if (outer <= 0) error("The outside size must be more than 0.");
  if (bore <= 0) error("The inside size must be more than 0.");
  if (length <= 0) error("The length must be more than 0.");
  if (clearance < 0) error("Hole clearance can't be negative.");
  if (issues.length) return issues;

  const { thickness } = thinnestWall(spacer);
  const where = spacer.boreShape === "star" ? " at the star's points" : "";
  if (bore >= outer) {
    error(
      `The inside (${show(bore)}) must be smaller than the outside (${show(outer)}).`,
    );
  } else if (thickness <= 0) {
    error(
      `The hole breaks through the outside${where}. Make the outside at least ${show(outer - 2 * thickness + 4 * LINE)}.`,
    );
  } else if (thickness < LINE - 1e-6) {
    error(
      `The wall is only ${show(thickness)}${where}. A 0.4 mm nozzle can't print that.`,
    );
  } else if (thickness < 2 * LINE - 1e-6) {
    warn(
      `The wall is only ${show(thickness)}${where}: one line of plastic. It will crack easily.`,
    );
  } else if (thickness < 3 * LINE - 1e-6) {
    warn(
      `The wall is ${show(thickness)}${where}: two lines of plastic. Fine for light loads only.`,
    );
  }

  if (length < 0.2) {
    error(`${show(length)} is less than one 0.2 mm layer.`);
  } else if (length < 0.8) {
    warn(`At ${show(length)} long this is a few layers thick and will bend.`);
  }
  if (
    !PRINTERS.some(
      (p) => length <= p.height && outer <= Math.min(p.width, p.depth) - 10,
    )
  ) {
    error("This is bigger than any Bambu printer can make. Check the units.");
  }
  if (length > outer * 6) {
    warn("Tall and narrow: it can tip over while printing. Add a brim.");
  }
  if (bore < 2) warn("Holes under 2 mm often close up. Plan to drill it out.");
  if (spacer.boreShape === "star") {
    const hole = boreOutline(spacer);
    if (circumradius(hole) - radiusAt(hole, 0) < 0.3) {
      warn(
        "The star's points are under 0.3 mm deep at this size and will print rounded. Use fewer points.",
      );
    }
  }
  if (clearance < 0.1) {
    warn("With this little clearance the hole will likely print too tight.");
  } else if (clearance > 0.6) {
    warn(`${Number(clearance.toFixed(2))} mm of clearance will feel loose.`);
  }
  return issues;
}

export function hasError(issues: Issue[]) {
  return issues.some((issue) => issue.level === "error");
}

/** A short description, like: 0.75 in round, 0.5 in hex bore, 0.5 in long. */
export function describeSpacer(spacer: Spacer, unit: Unit) {
  const show = (mm: number) => formatLength(mm, unit);
  return `${show(spacer.outer)} ${spacer.outerShape === "hex" ? "hex" : "round"}, ${show(spacer.bore)} ${
    spacer.boreShape === "star" ? `universal hex (${spacer.points})` : "round"
  } bore, ${show(spacer.length)} long`;
}

/** A file name without its extension. Sizes are in mm so the name has no slashes. */
export function spacerFileName(spacer: Spacer) {
  const mm = (value: number) => String(Number(value.toFixed(2)));
  return [
    "spacer",
    `${spacer.outerShape === "hex" ? "hex" : "od"}${mm(spacer.outer)}`,
    `${spacer.boreShape === "star" ? `star${spacer.points}-` : "id"}${mm(spacer.bore)}`,
    `len${mm(spacer.length)}mm`,
  ].join("_");
}

export const MAX_QUANTITY = 500;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
export const isSize = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

/** Reads a spacer from data that could be anything: saved in a browser, or sent to the server. */
export function readSpacer(value: unknown): Spacer | null {
  if (!isObject(value)) return null;
  const { outer, bore, clearance, length } = value;
  if (!isSize(outer) || !isSize(bore) || !isSize(clearance) || !isSize(length)) return null;
  return {
    outerShape: value.outerShape === "hex" ? "hex" : "circle",
    boreShape: value.boreShape === "star" ? "star" : "circle",
    points: STAR_POINTS.find((points) => points === value.points) ?? DEFAULT_SPACER.points,
    outer,
    bore,
    clearance,
    length,
  };
}
