import { STAR_POINTS, boreOutline, circumradius, radiusAt, type Bore } from "./shapes";
import type { Solid } from "./solid";
import { formatLength, type Unit } from "./units";

export type Issue = { level: "error" | "warning"; text: string };

/** Everything the shared pages, files and BearParts button need to know about one kind of part. */
export type PartKind<T> = {
  /** Where the browser keeps the mass print list. */
  storageKey: string;
  /** The app's name, for notes that travel with a file. */
  maker: string;
  one: string;
  many: string;
  initial: T;
  /** Leaves out the choice of units. Sizes are then always in inches. */
  inchesOnly?: boolean;
  /** Reads a part from data that could be anything: saved in a browser, or sent to the server. */
  read: (value: unknown) => T | null;
  /** What is wrong with these sizes. An error means the part can't be made. */
  check: (part: T, unit: Unit) => Issue[];
  /** Whether the sizes are complete enough to draw. */
  drawable: (part: T) => boolean;
  describe: (part: T, unit: Unit) => string;
  /** A file name without its extension, in plain ASCII. */
  fileName: (part: T) => string;
  solid: (part: T) => Solid;
};

export type Row<T> = { id: string; part: T; quantity: number };

export const MAX_QUANTITY = 500;

/** One line of plastic from a 0.4 mm nozzle. Walls are judged in lines. */
export const LINE = 0.4;

export const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;
export const isSize = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value >= 0;

export function hasError(issues: Issue[]) {
  return issues.some((issue) => issue.level === "error");
}

/** Judges a wall that is thicker than nothing. `what` is like "The wall" and `where` like " at the rim". */
export function checkWall(thickness: number, what: string, where: string, unit: Unit): Issue[] {
  const size = formatLength(thickness, unit);
  if (thickness < LINE - 1e-6) {
    return [{ level: "error", text: `${what} is only ${size}${where}. A 0.4 mm nozzle can't print that.` }];
  }
  if (thickness < 2 * LINE - 1e-6) {
    return [{ level: "warning", text: `${what} is only ${size}${where}: one line of plastic. It will crack easily.` }];
  }
  if (thickness < 3 * LINE - 1e-6) {
    return [{ level: "warning", text: `${what} is ${size}${where}: two lines of plastic. Fine for light loads only.` }];
  }
  return [];
}

/** Warnings about the hole itself. */
export function checkBore(part: Bore): Issue[] {
  const issues: Issue[] = [];
  const warn = (text: string) => issues.push({ level: "warning", text });
  if (part.bore < 2) warn("Holes under 2 mm often close up. Plan to drill it out.");
  if (part.boreShape === "star") {
    const hole = boreOutline(part);
    if (circumradius(hole) - radiusAt(hole, 0) < 0.3) {
      warn(
        "The star's points are under 0.3 mm deep at this size and will print rounded. Use fewer points.",
      );
    }
  }
  if (part.clearance < 0.1) {
    warn("With this little clearance the hole will likely print too tight.");
  } else if (part.clearance > 0.6) {
    warn(`${Number(part.clearance.toFixed(2))} mm of clearance will feel loose.`);
  }
  return issues;
}

export function readBore(value: Record<string, unknown>): Bore | null {
  const { bore, clearance } = value;
  if (!isSize(bore) || !isSize(clearance)) return null;
  return {
    boreShape: value.boreShape === "star" || value.boreShape === "hex" ? value.boreShape : "circle",
    points: STAR_POINTS.find((points) => points === value.points) ?? 18,
    bore,
    clearance,
  };
}

export function describeBore({ bore, boreShape, points }: Bore, unit: Unit) {
  const shape = { circle: "round", hex: "hex", star: `universal hex (${points})` }[boreShape];
  return `${formatLength(bore, unit)} ${shape} bore`;
}

/** A size in mm for a file name. */
export const mm = (value: number) => String(Number(value.toFixed(2)));

export const boreFileName = ({ bore, boreShape, points }: Bore) =>
  `${{ circle: "id", hex: "hex", star: `star${points}-` }[boreShape]}${mm(bore)}`;
