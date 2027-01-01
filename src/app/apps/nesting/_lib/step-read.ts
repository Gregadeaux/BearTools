import { simplify, sampleSpline } from "./curves";
import { toCorner, tidyLoop } from "./outline";
import {
  distance,
  flatten,
  isInside,
  loopBox,
  reverseLoop,
  signedArea,
  type Loop,
  type Point,
  type Shape,
} from "./shape";

/**
 * Reads the flat outline of plate parts from a STEP file. It doesn't build the
 * 3D model: it finds each body's largest flat face, the matching face on the
 * other side, and takes the edges around them, arcs included.
 */

export type StepPart = {
  /** In millimetres. */
  shape: Shape;
  thickness: number;
  warnings: string[];
};

type Value = number | string | null | Ref | Value[] | Typed;
type Ref = { ref: number };
type Typed = { type: string; args: Value[] };
type Vector = [number, number, number];

const isRef = (value: Value | undefined): value is Ref =>
  typeof value === "object" && value !== null && "ref" in value;
const isTyped = (value: Value | undefined): value is Typed =>
  typeof value === "object" && value !== null && "type" in value;
const list = (value: Value | undefined): Value[] => (Array.isArray(value) ? value : []);

const dot = (a: Vector, b: Vector) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const minus = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const unit = (a: Vector): Vector => {
  const length = Math.hypot(...a) || 1;
  return [a[0] / length, a[1] / length, a[2] / length];
};

/** Splits the file into its numbered lines. They are only read further when needed. */
function splitFile(file: string): Map<number, string> {
  const start = file.search(/\bDATA\s*(\([^;]*\))?\s*;/);
  if (!file.slice(0, 200).includes("ISO-10303-21") || start < 0) {
    throw new Error("This doesn't look like a STEP file.");
  }
  const entities = new Map<number, string>();
  // A line ends at a semicolon that isn't inside 'quotes' or a comment.
  const statement = /(?:'(?:[^']|'')*'|\/\*[\s\S]*?\*\/|[^;'])*;/g;
  statement.lastIndex = file.indexOf(";", start) + 1;
  for (let match; (match = statement.exec(file)); ) {
    const line = /^\s*(?:\/\*[\s\S]*?\*\/\s*)*#(\d+)\s*=\s*([\s\S]*);$/.exec(match[0]);
    if (line) entities.set(Number(line[1]), line[2]);
    else if (/^\s*ENDSEC/.test(match[0])) break;
  }
  return entities;
}

const TOKEN =
  /\s+|\/\*[\s\S]*?\*\/|'((?:[^']|'')*)'|#(\d+)|\.([A-Z0-9_]+)\.|([-+]?\d+\.?\d*(?:[Ee][-+]?\d+)?)|([A-Z_][A-Z0-9_]*)|"[^"]*"|([(),$*])/giy;

/** Reads one line: a name with values, or for a complex one several names. */
function parse(line: string): Typed[] {
  TOKEN.lastIndex = 0;
  const root: Value[] = [];
  const stack: Value[][] = [root];
  let name: string | null = null;
  while (TOKEN.lastIndex < line.length) {
    const match = TOKEN.exec(line);
    if (!match) break;
    const top = stack[stack.length - 1];
    const [, quoted, ref, flag, value, word, sign] = match;
    if (quoted !== undefined) top.push(quoted);
    else if (ref) top.push({ ref: Number(ref) });
    else if (flag) top.push(flag.toUpperCase());
    else if (value) top.push(Number(value));
    else if (word) name = word.toUpperCase();
    else if (sign === "(") {
      const inner: Value[] = [];
      top.push(name ? { type: name, args: inner } : inner);
      name = null;
      stack.push(inner);
    } else if (sign === ")") {
      if (stack.length > 1) stack.pop();
    } else if (sign === "$" || sign === "*") top.push(null);
  }
  const first = root[0];
  return (Array.isArray(first) ? first : root).filter(isTyped);
}

class StepFile {
  private lines: Map<number, string>;
  private read = new Map<number, Typed[]>();
  constructor(file: string) {
    this.lines = splitFile(file);
  }
  all(value: Value | undefined): Typed[] {
    if (isTyped(value)) return [value];
    if (!isRef(value)) return [];
    let parts = this.read.get(value.ref);
    if (!parts) {
      const line = this.lines.get(value.ref);
      parts = line ? parse(line) : [];
      this.read.set(value.ref, parts);
    }
    return parts;
  }
  /** The entity, if it is one of these types. */
  get(value: Value | undefined, ...types: string[]): Typed | null {
    return this.all(value).find(({ type }) => types.includes(type)) ?? null;
  }
  find(pattern: RegExp): Ref[] {
    return [...this.lines].filter(([, line]) => pattern.test(line)).map(([ref]) => ({ ref }));
  }
  triple(value: Value | undefined): Vector | null {
    const entity = this.get(value, "CARTESIAN_POINT", "DIRECTION");
    const at = list(entity?.args[1]).map(Number);
    return at.length === 3 && at.every(Number.isFinite) ? [at[0], at[1], at[2]] : null;
  }
  /** Where a circle or plane is: its centre, and which way it faces. */
  axis(value: Value | undefined): { at: Vector; z: Vector; x: Vector } | null {
    const entity = this.get(value, "AXIS2_PLACEMENT_3D");
    const at = this.triple(entity?.args[1]);
    if (!entity || !at) return null;
    const z = unit(this.triple(entity.args[2]) ?? [0, 0, 1]);
    const guess: Vector = this.triple(entity.args[3]) ?? (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
    const along = dot(guess, z);
    return { at, z, x: unit(minus(guess, [z[0] * along, z[1] * along, z[2] * along])) };
  }
}

/** Millimetres in one unit of the file. */
function fileScale(file: StepFile): number {
  const PREFIX: Record<string, number> = { MILLI: 1, CENTI: 10, DECI: 100, MICRO: 0.001, KILO: 1_000_000 };
  const scaleOf = (value: Value, depth = 0): number | null => {
    const parts = file.all(value);
    if (depth > 4 || !parts.some(({ type }) => type === "LENGTH_UNIT")) return null;
    const metric = parts.find(({ type }) => type === "SI_UNIT");
    if (metric) return typeof metric.args[0] === "string" ? PREFIX[metric.args[0]] ?? null : 1000;
    const converted = parts.find(({ type }) => type === "CONVERSION_BASED_UNIT");
    const measure = file.all(converted?.args[1]).find(({ type }) => type.includes("MEASURE_WITH_UNIT"));
    const amount = measure?.args[0];
    const times = isTyped(amount) ? Number(amount.args[0]) : NaN;
    const base = measure ? scaleOf(measure.args[1], depth + 1) : null;
    return base && times > 0 ? times * base : null;
  };
  for (const context of file.find(/GLOBAL_UNIT_ASSIGNED_CONTEXT/)) {
    for (const one of list(file.get(context, "GLOBAL_UNIT_ASSIGNED_CONTEXT")?.args[0])) {
      const scale = scaleOf(one);
      if (scale) return scale;
    }
  }
  return 1;
}

/** One edge of a face, in the direction the face goes around it. */
type Edge = { from: Vector; to: Vector; curve: Curve };
type Curve =
  | { kind: "line" }
  | { kind: "circle"; at: Vector; z: Vector; r: number; forward: boolean }
  | { kind: "points"; points: Vector[] };

function readEdge(file: StepFile, oriented: Value, scale: number): Edge | null {
  const use = file.get(oriented, "ORIENTED_EDGE");
  const edge = file.get(use?.args[3], "EDGE_CURVE");
  if (!use || !edge) return null;
  const point = (value: Value) => {
    const at = file.triple(file.get(value, "VERTEX_POINT")?.args[1]);
    return at && (at.map((c) => c * scale) as Vector);
  };
  const start = point(edge.args[1]);
  const end = point(edge.args[2]);
  if (!start || !end) return null;
  // The face can go around the edge backwards, and the edge can run its curve backwards.
  const ahead = use.args[4] !== "F";
  const along = edge.args[4] !== "F";

  let curve = edge.args[3];
  for (let i = 0; i < 4; i++) {
    const wrapper = file.get(curve, "SURFACE_CURVE", "SEAM_CURVE", "INTERSECTION_CURVE", "TRIMMED_CURVE");
    if (!wrapper) break;
    curve = wrapper.args[1];
  }
  const done = (shape: Curve): Edge =>
    ahead ? { from: start, to: end, curve: shape } : { from: end, to: start, curve: shape };

  if (file.get(curve, "LINE")) return done({ kind: "line" });
  const circle = file.get(curve, "CIRCLE");
  if (circle) {
    const axis = file.axis(circle.args[1]);
    const r = Number(circle.args[2]) * scale;
    if (!axis || !(r > 0)) return null;
    const at = axis.at.map((c) => c * scale) as Vector;
    return done({ kind: "circle", at, z: axis.z, r, forward: ahead === along });
  }

  let samples: Vector[] | null = null;
  const ellipse = file.get(curve, "ELLIPSE");
  if (ellipse) {
    const axis = file.axis(ellipse.args[1]);
    if (!axis) return null;
    const y = cross(axis.z, axis.x);
    const [a, b] = [Number(ellipse.args[2]), Number(ellipse.args[3])];
    samples = Array.from({ length: 721 }, (_, i) => {
      const t = (i / 720) * 2 * Math.PI;
      const [u, v] = [a * Math.cos(t), b * Math.sin(t)];
      return axis.at.map((c, k) => (c + axis.x[k] * u + y[k] * v) * scale) as Vector;
    });
  } else {
    samples = readSpline(file, curve, scale);
  }
  if (!samples) return null;
  const points = between(samples, start, end, along);
  return done({ kind: "points", points: ahead ? points : points.reverse() });
}

function readSpline(file: StepFile, curve: Value, scale: number): Vector[] | null {
  const parts = file.all(curve);
  const simple = parts.find(({ type }) => type === "B_SPLINE_CURVE_WITH_KNOTS");
  if (!simple) return null;
  // Written in one piece it starts with a name; written in parts, each has only its own values.
  const whole = parts.length === 1;
  const base = whole ? simple.args.slice(1) : parts.find(({ type }) => type === "B_SPLINE_CURVE")?.args;
  const own = whole ? simple.args.slice(6) : simple.args;
  if (!base) return null;
  const controls = list(base[1]).flatMap((one) => {
    const at = file.triple(one);
    return at ? [at] : [];
  });
  const counts = list(own[0]).map(Number);
  const knots = list(own[1]).flatMap((knot, i) => Array<number>(counts[i] || 0).fill(Number(knot)));
  const weights = parts.find(({ type }) => type === "RATIONAL_B_SPLINE_CURVE");
  const points = sampleSpline(
    Number(base[0]),
    knots,
    controls,
    weights ? list(weights.args[0]).map(Number) : null,
    Math.min(4000, 64 * controls.length),
  );
  return points && points.map((p) => p.map((c) => c * scale) as Vector);
}

/** The part of a curve between two corners, which are on it. `along` is which way to go. */
function between(samples: Vector[], start: Vector, end: Vector, along: boolean): Vector[] {
  const curve = along ? samples : [...samples].reverse();
  const nearest = (to: Vector) => {
    let best = 0;
    curve.forEach((p, i) => {
      if (Math.hypot(...minus(p, to)) < Math.hypot(...minus(curve[best], to)) - 1e-9) best = i;
    });
    return best;
  };
  const from = nearest(start);
  const to = nearest(end);
  const closed = Math.hypot(...minus(curve[0], curve[curve.length - 1])) < 1e-4;
  let middle: Vector[];
  if (from < to) middle = curve.slice(from + 1, to);
  else if (closed) middle = [...curve.slice(from + 1), ...curve.slice(1, to)];
  else middle = curve.slice(1, -1);
  return [start, ...middle, end];
}

type Frame = { x: Vector; y: Vector; z: Vector };
const project = ({ x, y }: Frame, p: Vector): Point => ({ x: dot(p, x), y: dot(p, y) });

/** An edge as seen looking straight at the face. */
function flatEdge({ from, to, curve }: Edge, frame: Frame): Loop {
  const a = project(frame, from);
  const b = project(frame, to);
  if (curve.kind === "line") return [{ ...a, bulge: 0 }];
  if (curve.kind === "points") {
    const points = simplify(curve.points.map((p) => project(frame, p)));
    return points.slice(0, -1).map((p) => ({ ...p, bulge: 0 }));
  }
  const centre = project(frame, curve.at);
  const left = dot(curve.z, frame.z) > 0 === curve.forward;
  const start = Math.atan2(a.y - centre.y, a.x - centre.x);
  let sweep = Math.atan2(b.y - centre.y, b.x - centre.x) - start;
  if (distance(a, b) < 1e-4) sweep = 2 * Math.PI;
  else {
    sweep = ((left ? sweep : -sweep) + 4 * Math.PI) % (2 * Math.PI);
  }
  // In halves, so a full circle works too.
  const turn = left ? 1 : -1;
  const middle = start + (turn * sweep) / 2;
  const bulge = turn * Math.tan(sweep / 8);
  return [
    { ...a, bulge },
    { x: centre.x + curve.r * Math.cos(middle), y: centre.y + curve.r * Math.sin(middle), bulge },
  ];
}

type Face = { normal: Vector; offset: number; bounds: Edge[][] };

function readFace(file: StepFile, value: Value, scale: number): { edges: Edge[]; face: Face | null } {
  const entity = file.get(value, "ADVANCED_FACE", "FACE_SURFACE");
  const bounds = list(entity?.args[1]).map((bound) => {
    const loop = file.get(file.get(bound, "FACE_OUTER_BOUND", "FACE_BOUND")?.args[1], "EDGE_LOOP");
    const oriented = list(loop?.args[1]);
    const edges = oriented.flatMap((one) => readEdge(file, one, scale) ?? []);
    return { edges, complete: oriented.length > 0 && edges.length === oriented.length };
  });
  const edges = bounds.flatMap((bound) => bound.edges);
  const plane = file.axis(file.get(entity?.args[2], "PLANE")?.args[1]);
  if (!plane || !bounds.length || bounds.some(({ complete }) => !complete)) return { edges, face: null };
  return {
    edges,
    face: {
      normal: plane.z,
      offset: dot(plane.at, plane.z) * scale,
      bounds: bounds.map((bound) => bound.edges),
    },
  };
}

/** The loops of a face, largest (the outline) first. */
function faceLoops(face: Face, frame: Frame): Loop[] {
  return face.bounds
    .map((edges) => tidyLoop(edges.flatMap((edge) => flatEdge(edge, frame))))
    .sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));
}

function frameFor(z: Vector, x?: Vector): Frame {
  const guess: Vector = x ?? (Math.abs(z[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0]);
  const along = dot(guess, z);
  const axis = unit(minus(guess, [z[0] * along, z[1] * along, z[2] * along]));
  return { x: axis, y: cross(z, axis), z };
}

function readBody(file: StepFile, shell: Ref, scale: number): StepPart | null {
  const faces = list(file.get(shell, "CLOSED_SHELL", "OPEN_SHELL")?.args[1]).map((one) =>
    readFace(file, one, scale),
  );
  const flat = faces.flatMap(({ face }) => face ?? []);
  const edges = faces.flatMap((one) => one.edges);
  if (!flat.length) return null;

  const outlineArea = (face: Face) => Math.abs(signedArea(faceLoops(face, frameFor(face.normal))[0]));
  const main = flat.reduce((best, face) => (outlineArea(face) > outlineArea(best) ? face : best));
  const z = main.normal;

  // Line the part up with its longest straight edge.
  let longest: Vector | undefined;
  for (const { from, to, curve } of main.bounds.flat()) {
    const along = minus(to, from);
    if (curve.kind === "line" && Math.hypot(...along) > Math.hypot(...(longest ?? [0, 0, 0])) + 1e-6) longest = along;
  }
  const frame = frameFor(z, longest);

  // Curved edges reach further than their ends, so this looks along them too.
  const around = edges.flatMap(({ from, to, curve }) =>
    curve.kind === "points" ? curve.points : curve.kind === "line" ? [from, to] : [from, to, ...circlePoints(curve, from, to)],
  );
  let [low, high] = [Infinity, -Infinity];
  for (const p of around) {
    low = Math.min(low, dot(p, z));
    high = Math.max(high, dot(p, z));
  }
  const thickness = high - low;

  const SAME = 0.01;
  const sideAt = (height: number) =>
    flat
      .filter(({ normal, offset }) => {
        const facing = dot(normal, z);
        return Math.abs(facing) > 1 - 1e-6 && Math.abs(offset * Math.sign(facing) - height) < SAME;
      })
      .map((face) => faceLoops(face, frame))
      .sort((a, b) => Math.abs(signedArea(b[0])) - Math.abs(signedArea(a[0])))[0];
  const sides = [sideAt(low), sideAt(high)].filter((side): side is Loop[] => Boolean(side));
  const warnings: string[] = [];
  if (sides.length < 2) warnings.push("It isn't flat on both sides, so check that this outline is right.");
  if (!sides.length) sides.push(faceLoops(main, frame));

  const [outer] = [...sides].map((side) => side[0]).sort((a, b) => Math.abs(signedArea(b)) - Math.abs(signedArea(a)));

  // A hole goes through where the openings on both sides overlap, which is the smaller of the two.
  const openings = sides.map((side) =>
    side.slice(1).map((loop) => ({ loop, polygon: flatten(loop, 0.05), area: Math.abs(signedArea(loop)) })),
  );
  const holes: Loop[] = [];
  let pockets = 0;
  if (openings.length === 2) {
    const within = (a: (typeof openings)[0][0], b: (typeof openings)[0][0]) =>
      a.area <= b.area * 1.0001 && isInside(middleOf(a.polygon), b.polygon);
    const [lower, upper] = openings;
    const used = new Set<Loop>();
    for (const [own, other] of [[lower, upper], [upper, lower]]) {
      for (const opening of own) {
        if (used.has(opening.loop)) continue;
        const match = other.find((candidate) => within(opening, candidate));
        if (!match) continue;
        holes.push(opening.loop);
        used.add(opening.loop).add(match.loop);
      }
    }
    pockets = lower.length + upper.length - [...lower, ...upper].filter(({ loop }) => used.has(loop)).length;
  } else holes.push(...openings[0].map(({ loop }) => loop));
  if (pockets) {
    warnings.push(
      `${pockets} ${pockets === 1 ? "pocket doesn't" : "pockets don't"} go all the way through, so ${pockets === 1 ? "it isn't" : "they aren't"} in the outline.`,
    );
  }

  const box = loopBox(outer);
  const seen = loopBox(around.map((p) => ({ ...project(frame, p), bulge: 0 })));
  const sticksOut = Math.max(box.minX - seen.minX, box.minY - seen.minY, seen.maxX - box.maxX, seen.maxY - box.maxY);
  if (sticksOut > 0.05) {
    warnings.push("Parts of it are wider than its flat faces, like a chamfer or a bend. Check the outline.");
  }
  const width = Math.min(box.maxX - box.minX, box.maxY - box.minY);
  if (thickness > width) warnings.push("It is thicker than it is wide, so it may not be a plate.");

  return {
    shape: toCorner({
      outer: signedArea(outer) > 0 ? outer : reverseLoop(outer),
      holes: holes.map((hole) => (signedArea(hole) < 0 ? hole : reverseLoop(hole))),
    }),
    thickness,
    warnings,
  };
}

/** A point inside the hole, for shapes that hold their own middle, or on its edge. */
function middleOf(polygon: Point[]): Point {
  const middle = {
    x: polygon.reduce((sum, p) => sum + p.x, 0) / polygon.length,
    y: polygon.reduce((sum, p) => sum + p.y, 0) / polygon.length,
  };
  return isInside(middle, polygon) ? middle : { x: (polygon[0].x + polygon[1].x) / 2, y: (polygon[0].y + polygon[1].y) / 2 };
}

/** Points along a circular edge, every few degrees. */
function circlePoints(curve: Extract<Curve, { kind: "circle" }>, from: Vector, to: Vector): Vector[] {
  const x = unit(minus(from, curve.at));
  const y = cross(curve.z, x);
  const end = minus(to, curve.at);
  const full = Math.hypot(...minus(from, to)) < 1e-4;
  let sweep = full ? 2 * Math.PI : Math.atan2(dot(end, y), dot(end, x));
  if (!full) sweep = curve.forward ? (sweep + 2 * Math.PI) % (2 * Math.PI) : -((2 * Math.PI - sweep) % (2 * Math.PI));
  return Array.from({ length: 47 }, (_, i) => {
    const t = (sweep * (i + 1)) / 48;
    const [u, v] = [curve.r * Math.cos(t), curve.r * Math.sin(t)];
    return curve.at.map((c, k) => c + x[k] * u + y[k] * v) as Vector;
  });
}

export function readStep(text: string): StepPart[] {
  const file = new StepFile(text);
  const scale = fileScale(file);
  const parts = file
    .find(/^\s*(CLOSED_SHELL|OPEN_SHELL)\b/)
    .flatMap((shell) => readBody(file, shell, scale) ?? []);
  if (!parts.length) throw new Error("No part with a flat face was found in this STEP file.");
  return parts;
}
