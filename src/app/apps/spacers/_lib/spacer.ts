import {
  boreFileName,
  checkBore,
  checkWall,
  describeBore,
  isObject,
  isSize,
  LINE,
  mm,
  readBore,
  type Issue,
  type PartKind,
} from "@/lib/printing/part";
import { fitsAnyPrinter } from "@/lib/printing/printers";
import {
  boreOutline,
  circumradius,
  outlineProfile,
  pointAt,
  type Bore,
  type Outline,
} from "@/lib/printing/shapes";
import type { Point, Solid } from "@/lib/printing/solid";
import { formatLength, type Unit } from "@/lib/printing/units";

export type OuterShape = "circle" | "hex";

/** Every length is in millimetres. Hex sizes are across the flats. */
export type Spacer = Bore & {
  outerShape: OuterShape;
  outer: number;
  length: number;
};

const DEFAULT_SPACER: Spacer = {
  outerShape: "circle",
  outer: 19.05,
  boreShape: "star",
  points: 18,
  bore: 12.7,
  clearance: 0.2,
  length: 12.7,
};

function outerOutline(spacer: Spacer): Outline {
  return {
    points: spacer.outerShape === "hex" ? 6 : 0,
    inradius: spacer.outer / 2,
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

/** What is wrong with these sizes. An error means the part can't be made. */
function checkSpacer(spacer: Spacer, unit: Unit): Issue[] {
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
  } else {
    issues.push(...checkWall(thickness, "The wall", where, unit));
  }

  if (length < 0.2) {
    error(`${show(length)} is less than one 0.2 mm layer.`);
  } else if (length < 0.8) {
    warn(`At ${show(length)} long this is a few layers thick and will bend.`);
  }
  if (!fitsAnyPrinter(outer, length)) {
    error("This is bigger than any Bambu printer can make. Check the units.");
  }
  if (length > outer * 6) {
    warn("Tall and narrow: it can tip over while printing. Add a brim.");
  }
  return [...issues, ...checkBore(spacer)];
}

function solid(spacer: Spacer): Solid {
  const bore = outlineProfile(boreOutline(spacer));
  const outer = outlineProfile(outerOutline(spacer));
  const top = spacer.length;
  return {
    rings: [
      { profile: bore, z: 0 },
      { profile: outer, z: 0 },
      { profile: outer, z: top },
      { profile: bore, z: top },
    ],
    footprint: { hex: spacer.outerShape === "hex", r: spacer.outer / 2 },
    height: top,
  };
}

export const spacers: PartKind<Spacer> = {
  storageKey: "beartools-spacers",
  maker: "Spacer Maker",
  one: "spacer",
  many: "spacers",
  initial: DEFAULT_SPACER,
  check: checkSpacer,
  solid,

  read(value) {
    if (!isObject(value)) return null;
    const { outer, length } = value;
    const bore = readBore(value);
    if (!bore || !isSize(outer) || !isSize(length)) return null;
    return { ...bore, outerShape: value.outerShape === "hex" ? "hex" : "circle", outer, length };
  },

  drawable: ({ outer, bore, length, clearance }) =>
    [outer, bore, length, clearance].every(isSize) && outer > 0 && bore > 0 && length > 0,

  /** Like: 0.75 in round, 0.5 in round bore, 0.5 in long. */
  describe: (spacer, unit) =>
    `${formatLength(spacer.outer, unit)} ${spacer.outerShape === "hex" ? "hex" : "round"}, ${describeBore(spacer, unit)}, ${formatLength(spacer.length, unit)} long`,

  fileName: (spacer) =>
    [
      "spacer",
      `${spacer.outerShape === "hex" ? "hex" : "od"}${mm(spacer.outer)}`,
      boreFileName(spacer),
      `len${mm(spacer.length)}mm`,
    ].join("_"),
};
