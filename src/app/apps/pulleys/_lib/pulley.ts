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
import { boreOutline, circumradius, outlineProfile, type Bore } from "@/lib/printing/shapes";
import type { Edge, Engraving, Point, Profile, Ring, Solid } from "@/lib/printing/solid";
import { formatLength, type Unit } from "@/lib/printing/units";
import { GLYPH, glyph } from "./glyphs";

export const BELT_WIDTHS = [9, 15, 25] as const;
export type BeltWidth = (typeof BELT_WIDTHS)[number];
export const FLANGES = ["both", "bottom", "none"] as const;
export type Flanges = (typeof FLANGES)[number];

/** Hex shaft sizes, across the flats. */
export const HEX_SHAFTS = [
  { size: 12.7, label: "1/2 in hex" },
  { size: 9.525, label: "3/8 in hex" },
] as const;

/** Every length is in millimetres. The hole is round, or a plain hex from HEX_SHAFTS. */
export type Pulley = Bore & {
  teeth: number;
  beltWidth: BeltWidth;
  flanges: Flanges;
  /** A raised ring on top that touches only the inner race of the bearing next to it. */
  boss: boolean;
  bossDiameter: number;
  bossLength: number;
  /** Extra holes on a circle around the middle, for bolting the pulley to something. */
  bolts: boolean;
  boltCircle: number;
  boltHole: number;
  boltCount: number;
};

export const BOLTS = { min: 2, max: 24 };
export const TEETH = { min: 12, max: 150 };

const DEFAULT_PULLEY: Pulley = {
  teeth: 24,
  beltWidth: 15,
  flanges: "both",
  boreShape: "hex",
  points: 18,
  bore: 12.7,
  clearance: 0.2,
  boss: true,
  // The inner race of a 1.125 in hex bearing: 19.05 on REV's, 19.2 to 19.3 on WCP's.
  bossDiameter: 19.05,
  bossLength: 3.175,
  // The common FRC pattern: six #10 screws on a 1.875 in circle.
  bolts: false,
  boltCircle: 47.625,
  boltHole: 4.978,
  boltCount: 6,
};

/*
 * HTD 5M. The outside diameter follows manufacturers' tables (Pfeifer's lists
 * 37.05 mm for 24 teeth). The groove is the one on WCP's 12 tooth pulley: one
 * arc, with a rounded tip on each side. See README.md.
 */
const PITCH = 5;
/** From the belt's pitch line, where its cords are, down to the tips of the teeth. */
const PITCH_LINE = 0.5715;
const GROOVE = { radius: 1.5, depth: 2.06, tip: 0.43 };
/** Added all around each groove, because they print small. */
const GROOVE_ROOM = 0.1;

/** Space beside the belt, so it doesn't rub on both flanges. */
const SIDE_ROOM = 1;
/** How far a flange stands out past the teeth, and how thick its edge is. */
const FLANGE = { height: 2, edge: 1 };
/** A narrow flat where the teeth meet a flange, so their edges never coincide. */
const LEDGE = 0.2;
const MARK = { depth: 0.6, smallest: 2.5, largest: 6, margin: 0.6 };

export const pitchDiameter = ({ teeth }: Pulley) => (teeth * PITCH) / Math.PI;
export const outsideDiameter = (pulley: Pulley) => pitchDiameter(pulley) - 2 * PITCH_LINE;
export const flangeDiameter = (pulley: Pulley) => outsideDiameter(pulley) + 2 * FLANGE.height;
const widest = (pulley: Pulley) =>
  pulley.flanges === "none" ? outsideDiameter(pulley) : flangeDiameter(pulley);
/** Radius at the bottom of the grooves. */
export const rootRadius = (pulley: Pulley) =>
  outsideDiameter(pulley) / 2 - GROOVE.depth - GROOVE_ROOM;
/** The flat on top reaches from the boss or hole out to here. */
const topRadius = (pulley: Pulley) =>
  pulley.flanges === "both" ? flangeDiameter(pulley) / 2 : rootRadius(pulley);

const FLANGE_THICKNESS = FLANGE.edge + FLANGE.height - LEDGE;

/** Without the boss. */
function bodyHeight({ beltWidth, flanges }: Pulley) {
  const count = flanges === "both" ? 2 : flanges === "bottom" ? 1 : 0;
  return beltWidth + SIDE_ROOM + count * FLANGE_THICKNESS;
}
export const totalHeight = (pulley: Pulley) =>
  bodyHeight(pulley) + (pulley.boss ? pulley.bossLength : 0);

export function toothProfile(pulley: Pulley): Profile {
  const outer = outsideDiameter(pulley) / 2;
  const { tip } = GROOVE;
  const radius = GROOVE.radius + GROOVE_ROOM;
  const centre = outer - GROOVE.depth + GROOVE.radius;
  // The tip's arc touches the outside circle from within and the groove's arc from outside.
  const along = ((outer - tip) ** 2 - (radius + tip) ** 2 + centre ** 2) / (2 * centre);
  const side = Math.sqrt((outer - tip) ** 2 - along ** 2);
  const inner = radius / (radius + tip);
  const grooveEnd = { x: centre + (along - centre) * inner, y: side * inner };
  const tipEnd = { x: (along * outer) / (outer - tip), y: (side * outer) / (outer - tip) };

  const edges = Array.from({ length: pulley.teeth }, (_, i): Edge[] => {
    const angle = (i * 2 * Math.PI) / pulley.teeth;
    const turn = (x: number, y: number): Point => ({
      x: x * Math.cos(angle) - y * Math.sin(angle),
      y: x * Math.sin(angle) + y * Math.cos(angle),
    });
    return [
      { from: turn(tipEnd.x, -tipEnd.y), arc: { ...turn(along, -side), r: tip, ccw: true } },
      { from: turn(grooveEnd.x, -grooveEnd.y), arc: { ...turn(centre, 0), r: radius, ccw: false } },
      { from: turn(grooveEnd.x, grooveEnd.y), arc: { ...turn(along, side), r: tip, ccw: true } },
      { from: turn(tipEnd.x, tipEnd.y), arc: { x: 0, y: 0, r: outer, ccw: true } },
    ];
  });
  return { edges: edges.flat() };
}

/** Radius of the bolt holes as printed. */
const boltRadius = ({ boltHole, clearance }: Pulley) => (boltHole + clearance) / 2;

/** Turned so the top of the face, where the tooth count goes, is between two holes. */
const boltAngles = ({ boltCount }: Pulley) =>
  Array.from({ length: boltCount }, (_, i) => Math.PI / 2 + ((i + 0.5) * 2 * Math.PI) / boltCount);

/** The biggest the tooth count can be, and where its lower edge goes. */
function markSpace(pulley: Pulley, letters: number) {
  const inner =
    (pulley.boss ? pulley.bossDiameter / 2 : circumradius(boreOutline(pulley))) + MARK.margin;
  const outer = topRadius(pulley) - MARK.margin;
  const between = (from: number, to: number) => {
    const size = Math.min(MARK.largest, to - from);
    return { size, bottom: (from + to - size) / 2 };
  };
  const whole = between(inner, outer);
  if (!pulley.bolts) return whole;

  const circle = pulley.boltCircle / 2;
  const keepOut = boltRadius(pulley) + MARK.margin;
  const options = [between(inner, circle - keepOut), between(circle + keepOut, outer)];
  // Or next to the holes, as large as fits between two of them.
  for (let size = whole.size; size >= MARK.smallest; size -= 0.25) {
    const bottom = (inner + outer - size) / 2;
    const width = ((letters * (GLYPH.width + GLYPH.space) - GLYPH.space) * size) / GLYPH.height;
    const room = Math.PI / pulley.boltCount - (width * 1.03) / 2 / (bottom + size / 2);
    if (room > 0 && circle * Math.sin(Math.min(room, Math.PI / 2)) >= keepOut) {
      options.push({ size, bottom });
      break;
    }
  }
  return options.reduce((a, b) => (b.size > a.size ? b : a));
}

/** The tooth count, curved around the boss. Null when there is no room to print it. */
export function toothMark(pulley: Pulley): Engraving["shapes"] | null {
  const letters = [...`${pulley.teeth}T`];
  const { size, bottom } = markSpace(pulley, letters.length);
  if (!(size >= MARK.smallest)) return null;
  const square = size / GLYPH.height;
  const middle = bottom + size / 2;
  const step = ((GLYPH.width + GLYPH.space) * square) / middle;
  return letters.map((letter, i) => {
    const angle = Math.PI / 2 - (i - (letters.length - 1) / 2) * step;
    // Bends the letter around the centre. The slight bulge (0.02 mm) keeps corners from
    // lining up exactly, which would make the STL's triangulation leave gaps.
    const place = ({ x, y }: Point): Point => {
      const bulge = 1 + 0.004 * (y - GLYPH.height / 2) ** 2;
      const turn = angle - ((x - GLYPH.width / 2) * square * bulge) / middle;
      const out = bottom + y * square;
      return { x: out * Math.cos(turn), y: out * Math.sin(turn) };
    };
    const { outline, islands } = glyph(letter);
    return { outline: outline.map(place), islands: islands.map((island) => island.map(place)) };
  });
}

/**
 * Printed as it stands: the boss on top, and the flange on the bed flat. The
 * flanges slope at 45 degrees toward the belt, so the top one needs no support.
 */
function solid(pulley: Pulley): Solid {
  const bore = outlineProfile(boreOutline(pulley));
  const teeth = toothProfile(pulley);
  const flange: Profile = { radius: flangeDiameter(pulley) / 2 };
  const neck: Profile = { radius: outsideDiameter(pulley) / 2 + LEDGE };
  const face = pulley.beltWidth + SIDE_ROOM;

  const rings: Ring[] = [{ profile: bore, z: 0 }];
  let z = 0;
  if (pulley.flanges !== "none") {
    rings.push({ profile: flange, z: 0 }, { profile: flange, z: FLANGE.edge });
    z = FLANGE_THICKNESS;
    rings.push({ profile: neck, z });
  }
  rings.push({ profile: teeth, z }, { profile: teeth, z: z + face });
  z += face;
  if (pulley.flanges === "both") {
    const end = bodyHeight(pulley);
    rings.push(
      { profile: neck, z },
      { profile: flange, z: end - FLANGE.edge },
      { profile: flange, z: end },
    );
    z = end;
  }
  const top = rings.length - 1;
  const shapes = toothMark(pulley);
  const engraving = shapes ? { ring: top, depth: MARK.depth, shapes } : undefined;
  const through = pulley.bolts
    ? {
        ring: top,
        radius: boltRadius(pulley),
        centres: boltAngles(pulley).map((angle) => ({
          x: (pulley.boltCircle / 2) * Math.cos(angle),
          y: (pulley.boltCircle / 2) * Math.sin(angle),
        })),
      }
    : undefined;
  if (pulley.boss) {
    const boss: Profile = { radius: pulley.bossDiameter / 2 };
    rings.push({ profile: boss, z });
    z += pulley.bossLength;
    rings.push({ profile: boss, z });
  }
  rings.push({ profile: bore, z });
  return {
    rings,
    engraving,
    through,
    footprint: { hex: false, r: widest(pulley) / 2 },
    height: z,
  };
}

/** The thinnest place between the hole and the grooves or the boss. */
export function thinnestWall(pulley: Pulley) {
  const hole = circumradius(boreOutline(pulley));
  const teeth = rootRadius(pulley) - hole;
  const boss = pulley.boss ? pulley.bossDiameter / 2 - hole : Infinity;
  return boss < teeth
    ? { thickness: boss, at: "boss" as const }
    : { thickness: teeth, at: "teeth" as const };
}

const isBoltCount = (count: number) =>
  Number.isInteger(count) && count >= BOLTS.min && count <= BOLTS.max;

/** Bolt holes must stay clear of the teeth, the middle and each other. */
function checkBolts(pulley: Pulley, unit: Unit): Issue[] {
  const { boltCircle, boltCount, boss, bossDiameter } = pulley;
  const error = (text: string): Issue[] => [{ level: "error", text }];
  const radius = boltRadius(pulley);
  const toTeeth = rootRadius(pulley) - boltCircle / 2 - radius;
  const middle = boss ? bossDiameter / 2 : circumradius(boreOutline(pulley));
  const toMiddle = boltCircle / 2 - radius - middle;
  const apart = boltCircle * Math.sin(Math.PI / boltCount) - 2 * radius;

  const issues: Issue[] = [];
  if (toTeeth < LINE) {
    const needed = Math.ceil(
      ((boltCircle / 2 + radius + 3 * LINE + GROOVE.depth + GROOVE_ROOM + PITCH_LINE) * 2 * Math.PI) /
        PITCH,
    );
    issues.push(
      ...error(
        `The bolt holes run into the teeth. Use ${needed <= TEETH.max ? `at least ${needed} teeth, or ` : ""}a smaller bolt circle.`,
      ),
    );
  } else {
    issues.push(...checkWall(toTeeth, "The wall", " between the bolt holes and the teeth", unit));
  }
  if (toMiddle < LINE) {
    issues.push(
      ...error(
        `The bolt holes run into the ${boss ? "boss. Make the bolt circle bigger, or turn the boss off" : "middle hole. Make the bolt circle bigger"}.`,
      ),
    );
  } else if (!boss) {
    // Next to a boss the plastic carries on underneath, down to the middle hole.
    issues.push(...checkWall(toMiddle, "The wall", " between the bolt holes and the middle hole", unit));
  }
  if (apart < LINE) {
    issues.push(...error("The bolt holes run into each other. Use fewer or smaller holes, or a bigger bolt circle."));
  } else {
    issues.push(...checkWall(apart, "The wall", " between the bolt holes", unit));
  }
  return issues;
}

function check(pulley: Pulley, unit: Unit): Issue[] {
  const { teeth, bore, clearance, boss, bossDiameter, bossLength } = pulley;
  const show = (size: number) => formatLength(size, unit);
  const issues: Issue[] = [];
  const error = (text: string) => issues.push({ level: "error", text });
  const warn = (text: string) => issues.push({ level: "warning", text });

  const sizes = [
    bore,
    clearance,
    ...(boss ? [bossDiameter, bossLength] : []),
    ...(pulley.bolts ? [pulley.boltCircle, pulley.boltHole] : []),
  ];
  if (!sizes.every(Number.isFinite)) {
    error("Fill in every size with a number.");
    return issues;
  }
  if (!Number.isInteger(teeth) || teeth < TEETH.min || teeth > TEETH.max) {
    error(`Use ${TEETH.min} to ${TEETH.max} teeth.`);
  }
  if (bore <= 0) error("The hole size must be more than 0.");
  if (clearance < 0) error("Hole clearance can't be negative.");
  if (boss && bossDiameter <= 0) error("The boss diameter must be more than 0.");
  if (boss && bossLength < LINE) error(`The boss must stick out at least ${show(LINE)}.`);
  if (pulley.bolts && (pulley.boltCircle <= 0 || pulley.boltHole <= 0)) {
    error("The bolt circle and its holes must be more than 0.");
  }
  if (pulley.bolts && !isBoltCount(pulley.boltCount)) {
    error(`Use ${BOLTS.min} to ${BOLTS.max} bolt holes.`);
  }
  if (issues.length) return issues;

  const hole = circumradius(boreOutline(pulley));
  const wall = rootRadius(pulley) - hole;
  if (wall <= 0) {
    const needed = Math.ceil(
      ((hole + 4 * LINE + GROOVE.depth + GROOVE_ROOM + PITCH_LINE) * 2 * Math.PI) / PITCH,
    );
    error(
      `The hole breaks into the teeth. ${needed <= TEETH.max ? `Use at least ${needed} teeth, or a smaller hole.` : "Use a smaller hole."}`,
    );
  } else {
    issues.push(...checkWall(wall, "The wall", " between the hole and the teeth", unit));
  }
  if (boss) {
    const bossWall = bossDiameter / 2 - hole;
    if (bossWall <= 0) {
      error("The hole is bigger than the boss. Make the boss wider, or turn it off.");
    } else {
      issues.push(...checkWall(bossWall, "The boss's wall", "", unit));
    }
    if (bossDiameter / 2 > topRadius(pulley) - LEDGE) {
      error(
        pulley.flanges === "both"
          ? "The boss is wider than the flange. Use more teeth, or turn the boss off."
          : "The boss covers the teeth, so the belt can't go on. Use more teeth or both flanges, or turn the boss off.",
      );
    }
  }
  if (pulley.bolts && wall > 0) issues.push(...checkBolts(pulley, unit));
  if (!fitsAnyPrinter(widest(pulley), totalHeight(pulley))) {
    error("This is bigger than any Bambu printer can make.");
  }
  if (teeth < 15) {
    warn("With this few teeth the belt bends tightly and only a few teeth carry the load.");
  }
  if (!issues.some(({ level }) => level === "error") && !toothMark(pulley)) {
    warn("There is no room on top for the tooth count, so it is left off.");
  }
  return [...issues, ...checkBore(pulley)];
}

export const pulleys: PartKind<Pulley> = {
  storageKey: "beartools-pulleys",
  maker: "Pulley Maker",
  one: "pulley",
  many: "pulleys",
  initial: DEFAULT_PULLEY,
  inchesOnly: true,
  check,
  solid,

  read(value) {
    if (!isObject(value)) return null;
    const bore = readBore(value);
    const { teeth, bossDiameter, bossLength } = value;
    if (!bore || !isSize(teeth)) return null;
    if (!isSize(bossDiameter) || !isSize(bossLength)) return null;
    const hex = bore.boreShape !== "circle";
    return {
      ...bore,
      boreShape: hex ? "hex" : "circle",
      bore: hex
        ? (HEX_SHAFTS.find(({ size }) => size === bore.bore)?.size ?? DEFAULT_PULLEY.bore)
        : bore.bore,
      teeth,
      bossDiameter,
      bossLength,
      boss: value.boss === true,
      // Lists saved before bolt circles existed have none of these.
      bolts: value.bolts === true,
      boltCircle: isSize(value.boltCircle) ? value.boltCircle : DEFAULT_PULLEY.boltCircle,
      boltHole: isSize(value.boltHole) ? value.boltHole : DEFAULT_PULLEY.boltHole,
      boltCount: isSize(value.boltCount) ? value.boltCount : DEFAULT_PULLEY.boltCount,
      beltWidth: BELT_WIDTHS.find((width) => width === value.beltWidth) ?? DEFAULT_PULLEY.beltWidth,
      flanges: FLANGES.find((flanges) => flanges === value.flanges) ?? DEFAULT_PULLEY.flanges,
    };
  },

  drawable: (pulley) =>
    Number.isInteger(pulley.teeth) &&
    pulley.teeth >= TEETH.min &&
    pulley.teeth <= TEETH.max &&
    isSize(pulley.bore) &&
    pulley.bore > 0 &&
    isSize(pulley.clearance) &&
    (!pulley.boss ||
      (isSize(pulley.bossDiameter) && pulley.bossDiameter > 0 && isSize(pulley.bossLength))) &&
    (!pulley.bolts ||
      (isSize(pulley.boltCircle) && isSize(pulley.boltHole) && isBoltCount(pulley.boltCount))),

  /** Like: 24T for 15 mm belt, 0.5 in hex bore. */
  describe: (pulley, unit) =>
    [
      `${pulley.teeth}T for ${pulley.beltWidth} mm belt`,
      describeBore(pulley, unit),
      ...(pulley.flanges === "both" ? [] : [pulley.flanges === "none" ? "no flanges" : "one flange"]),
      ...(pulley.boss ? [] : ["no boss"]),
      ...(pulley.bolts
        ? [
            `${pulley.boltCount} holes of ${formatLength(pulley.boltHole, unit)} on a ${formatLength(pulley.boltCircle, unit)} circle`,
          ]
        : []),
    ].join(", "),

  fileName: (pulley) =>
    [
      "pulley_htd5",
      `${pulley.teeth}t`,
      `${pulley.beltWidth}wide`,
      boreFileName(pulley),
      ...(pulley.flanges === "both" ? [] : [pulley.flanges === "none" ? "noflange" : "1flange"]),
      ...(pulley.boss ? [`boss${mm(pulley.bossDiameter)}x${mm(pulley.bossLength)}`] : []),
      ...(pulley.bolts
        ? [`bolts${pulley.boltCount}x${mm(pulley.boltHole)}on${mm(pulley.boltCircle)}`]
        : []),
    ].join("_"),
};
