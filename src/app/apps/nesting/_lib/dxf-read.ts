import { simplify, sampleSpline } from "./curves";
import { circleLoop, joinPieces, partsFromLoops, type Piece } from "./outline";
import { distance, type Loop, type Point, type Shape } from "./shape";

/** Reads the outlines in a text DXF. Text, dimensions, hatches and points are skipped. */

export type DxfUnit = "in" | "mm";

export type DxfResult = {
  /** In millimetres. */
  shapes: Shape[];
  unit: DxfUnit;
  /** True when the file doesn't say, so the unit is a guess from the part's size. */
  guessed: boolean;
  warnings: string[];
};

/** Millimetres in one drawing unit, by the file's $INSUNITS. */
const UNITS: Record<number, number> = { 1: 25.4, 2: 304.8, 4: 1, 5: 10, 6: 1000, 9: 0.0254, 10: 914.4, 14: 100 };

type Entity = { type: string; codes: [number, string][] };
type Block = { base: Point; entities: Entity[] };
type Matrix = [a: number, b: number, c: number, d: number, e: number, f: number];

const number = ({ codes }: Entity, code: number, otherwise = 0) => {
  const found = codes.find(([c]) => c === code);
  const value = found ? Number(found[1]) : otherwise;
  return Number.isFinite(value) ? value : otherwise;
};
const text = ({ codes }: Entity, code: number) => codes.find(([c]) => c === code)?.[1] ?? "";
const numbers = ({ codes }: Entity, code: number) =>
  codes.filter(([c]) => c === code).map(([, value]) => Number(value));

/** x' = a·x + c·y + e, y' = b·x + d·y + f */
const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
];
const apply = (m: Matrix, x: number, y: number): Point => ({
  x: m[0] * x + m[2] * y + m[4],
  y: m[1] * x + m[3] * y + m[5],
});
const MIRROR: Matrix = [-1, 0, 0, 1, 0, 0];

function readEntities(file: string) {
  const lines = file.split(/\r\n|\r|\n/);
  const sections = new Map<string, Entity[]>();
  const header: Entity = { type: "HEADER", codes: [] };
  let section = "";
  let naming = false;
  let current: Entity | null = null;
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number(lines[i]);
    const value = lines[i + 1].trim();
    if (!Number.isInteger(code)) throw new Error("This doesn't look like a text DXF.");
    if (code === 0) {
      naming = value === "SECTION";
      current = null;
      if (value === "ENDSEC" || naming) section = "";
      else if (value === "EOF") break;
      else {
        current = { type: value, codes: [] };
        sections.get(section)?.push(current);
      }
    } else if (naming && code === 2) {
      section = value;
      naming = false;
      sections.set(section, []);
    } else if (current) current.codes.push([code, value]);
    else if (section === "HEADER") header.codes.push([code, value]);
  }
  return { sections, header };
}

function readBlocks(entities: Entity[]) {
  const blocks = new Map<string, Block>();
  let block: Block | null = null;
  for (const entity of entities) {
    if (entity.type === "BLOCK") {
      block = { base: { x: number(entity, 10), y: number(entity, 20) }, entities: [] };
      blocks.set(text(entity, 2), block);
    } else if (entity.type === "ENDBLK") block = null;
    else block?.entities.push(entity);
  }
  return blocks;
}

/** Lines through the points, closed back to the first one if asked. */
function path(points: Point[], closed = false): Piece[] {
  const all = closed ? [...points, points[0]] : points;
  return all.slice(1).map((b, i) => ({ a: all[i], b, bulge: 0 }));
}

/** LWPOLYLINE repeats 10, 20 and 42 for every corner. */
function lightCorners({ codes }: Entity): Loop {
  const corners: Loop = [];
  for (const [code, value] of codes) {
    if (code === 10) corners.push({ x: Number(value), y: 0, bulge: 0 });
    const last = corners[corners.length - 1];
    if (code === 20 && last) last.y = Number(value);
    if (code === 42 && last) last.bulge = Number(value);
  }
  return corners;
}

/** Where CAD programs put the bend lines of a flat pattern, like SHEETMETAL_BEND_LINES_UP. */
const BEND_LAYER = /(^|[^a-z])bend(s|[ _-]?lines?)?([^a-z]|$)/i;

function collect(
  entities: Entity[],
  blocks: Map<string, Block>,
  place: Matrix,
  scale: number,
  out: { pieces: Piece[]; loops: Loop[]; skipped: Set<string> },
  depth = 0,
) {
  for (let i = 0; i < entities.length; i++) {
    const entity = entities[i];
    const { type } = entity;
    // 67 marks the printed sheet around a drawing, which isn't part of the model.
    if (number(entity, 67) === 1 || /^defpoints$/i.test(text(entity, 8))) continue;
    if (BEND_LAYER.test(text(entity, 8))) {
      out.skipped.add("the bend lines");
      continue;
    }
    // Drawn on a plane seen from behind: everything flat is stored mirrored.
    const m = number(entity, 230, 1) < 0 && type !== "LINE" && type !== "SPLINE" && type !== "ELLIPSE"
      ? multiply(place, MIRROR)
      : place;
    const flip = m[0] * m[3] - m[1] * m[2] < 0 ? -1 : 1;
    const even = Math.abs(Math.hypot(m[0], m[1]) - Math.hypot(m[2], m[3])) < 1e-9 * scale + 1e-12;
    const points = (list: Point[]) => simplify(list.map(({ x, y }) => apply(m, x, y)));

    if (type === "LINE") {
      out.pieces.push({
        a: apply(m, number(entity, 10), number(entity, 20)),
        b: apply(m, number(entity, 11), number(entity, 21)),
        bulge: 0,
      });
    } else if (type === "CIRCLE" || type === "ARC") {
      const x = number(entity, 10);
      const y = number(entity, 20);
      const r = number(entity, 40);
      if (!(r > 0)) continue;
      const from = type === "ARC" ? (number(entity, 50) * Math.PI) / 180 : 0;
      let sweep = type === "ARC" ? (number(entity, 51) * Math.PI) / 180 - from : 2 * Math.PI;
      while (sweep <= 1e-9) sweep += 2 * Math.PI;
      const at = (angle: number) => ({ x: x + r * Math.cos(angle), y: y + r * Math.sin(angle) });
      if (!even) {
        out.pieces.push(...path(points(Array.from({ length: 361 }, (_, k) => at(from + (sweep * k) / 360)))));
      } else if (sweep > 2 * Math.PI - 1e-6) {
        const c = apply(m, x, y);
        out.loops.push(circleLoop(c.x, c.y, r * Math.hypot(m[0], m[1])));
      } else {
        // Halves, because a bulge gets inexact near a full circle.
        for (let half = 0; half < 2; half++) {
          const a = at(from + (sweep * half) / 2);
          const b = at(from + (sweep * (half + 1)) / 2);
          out.pieces.push({ a: apply(m, a.x, a.y), b: apply(m, b.x, b.y), bulge: flip * Math.tan(sweep / 8) });
        }
      }
    } else if (type === "LWPOLYLINE" || type === "POLYLINE") {
      let corners = type === "LWPOLYLINE" ? lightCorners(entity) : [];
      if (type === "POLYLINE") {
        while (entities[i + 1]?.type === "VERTEX") {
          const corner = entities[++i];
          // 16 marks a control point of a curve, not a point on it.
          if (number(corner, 70) & 16) continue;
          corners.push({ x: number(corner, 10), y: number(corner, 20), bulge: number(corner, 42) });
        }
      }
      corners = corners.map(({ x, y, bulge }) => ({ ...apply(m, x, y), bulge: bulge * flip }));
      if (corners.length < 2) continue;
      if (number(entity, 70) & 1) out.loops.push(corners);
      else corners.slice(1).forEach((b, k) => out.pieces.push({ a: corners[k], b, bulge: corners[k].bulge }));
    } else if (type === "ELLIPSE") {
      const [x, y, mx, my, ratio] = [10, 20, 11, 21, 40].map((code) => number(entity, code));
      const side = number(entity, 230, 1) < 0 ? -1 : 1;
      const from = number(entity, 41);
      let to = number(entity, 42, 2 * Math.PI);
      if (to <= from) to += 2 * Math.PI;
      out.pieces.push(
        ...path(
          points(
            Array.from({ length: 361 }, (_, k) => {
              const t = from + ((to - from) * k) / 360;
              const c = Math.cos(t);
              const s = Math.sin(t) * ratio * side;
              return { x: x + mx * c - my * s, y: y + my * c + mx * s };
            }),
          ),
        ),
      );
    } else if (type === "SPLINE") {
      const ys = numbers(entity, 20);
      const controls = numbers(entity, 10).map((x, k) => [x, ys[k]]);
      const weights = numbers(entity, 41);
      const fitY = numbers(entity, 21);
      const curve =
        sampleSpline(
          number(entity, 71, 3),
          numbers(entity, 40),
          controls,
          weights.length === controls.length ? weights : null,
          Math.min(4000, 64 * controls.length),
        )?.map(([x, y]) => ({ x, y })) ?? numbers(entity, 11).map((x, k) => ({ x, y: fitY[k] }));
      if (curve.length < 2) out.skipped.add("a spline that can't be read");
      else out.pieces.push(...path(points(curve)));
    } else if (type === "INSERT") {
      const block = blocks.get(text(entity, 2));
      if (!block || depth > 8) continue;
      const angle = (number(entity, 50) * Math.PI) / 180;
      const sx = number(entity, 41, 1);
      const sy = number(entity, 42, 1);
      const [c, s] = [Math.cos(angle), Math.sin(angle)];
      const columns = Math.min(1000, Math.max(1, number(entity, 70, 1)));
      const rows = Math.min(1000, Math.max(1, number(entity, 71, 1)));
      for (let k = 0; k < columns * rows; k++) {
        const dx = (k % columns) * number(entity, 44);
        const dy = Math.floor(k / columns) * number(entity, 45);
        const own: Matrix = [
          c * sx,
          s * sx,
          -s * sy,
          c * sy,
          number(entity, 10) + c * dx - s * dy,
          number(entity, 20) + s * dx + c * dy,
        ];
        const base: Matrix = [1, 0, 0, 1, -block.base.x, -block.base.y];
        collect(block.entities, blocks, multiply(multiply(m, own), base), scale, out, depth + 1);
      }
    } else if (type === "3DSOLID" || type === "REGION" || type === "BODY") {
      out.skipped.add("a solid, which a DXF can't share. Export the face or sketch instead");
    }
  }
}

/** `force` overrides what the file says, for when it is wrong or doesn't say. */
export function readDxf(file: string, force?: DxfUnit): DxfResult {
  if (file.startsWith("AutoCAD Binary DXF")) {
    throw new Error("This is a binary DXF. Save it as a text (ASCII) DXF and try again.");
  }
  const { sections, header } = readEntities(file);
  const entities = sections.get("ENTITIES");
  if (!entities?.length) throw new Error("There is nothing drawn in this DXF.");
  const blocks = readBlocks(sections.get("BLOCKS") ?? []);

  const at = header.codes.findIndex(([code, value]) => code === 9 && value === "$INSUNITS");
  const declared = at < 0 ? undefined : UNITS[Number(header.codes[at + 1]?.[1])];
  let scale = force ? (force === "in" ? 25.4 : 1) : declared;
  const guessed = !scale;
  if (!scale) {
    // Few robot parts are over 30 inches long, and few are under 30 mm.
    const probe = { pieces: [] as Piece[], loops: [] as Loop[], skipped: new Set<string>() };
    collect(entities, blocks, [1, 0, 0, 1, 0, 0], 1, probe);
    const all = [...probe.pieces.flatMap(({ a, b }) => [a, b]), ...probe.loops.flat()];
    const first = all[0] ?? { x: 0, y: 0 };
    scale = all.some((p) => distance(p, first) > 30) ? 1 : 25.4;
  }

  const found = { pieces: [] as Piece[], loops: [] as Loop[], skipped: new Set<string>() };
  collect(entities, blocks, [scale, 0, 0, scale, 0, 0], scale, found);
  const { loops, open } = joinPieces(found.pieces);
  const shapes = partsFromLoops([...found.loops, ...loops]);

  const warnings = [...found.skipped].map((what) => `Skipped ${what}.`);
  if (!shapes.length) {
    throw new Error(
      open
        ? "No closed outline found. The lines don't meet, so there is a gap somewhere in the outline."
        : warnings[0] ?? "No closed outline found in this DXF.",
    );
  }
  if (open) {
    warnings.push(
      `${open} ${open === 1 ? "line isn't" : "lines aren't"} part of a closed outline and won't be cut.`,
    );
  }
  return { shapes, unit: scale === 25.4 || scale === 304.8 || scale === 914.4 ? "in" : "mm", guessed, warnings };
}
