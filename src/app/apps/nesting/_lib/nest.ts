import { boundsOf, contains, distanceTo, mayTouch, overlap, slide, type Bounds, type Edge, type Shared, type Solid } from "./exact";
import type { NestJob, NestPart, NestResult } from "./job";
import { Grid, runsOf, type Ring, type Runs } from "./raster";
import { arcOf, distance, flatten, loopBox, placeLoop, shapeArea, type Loop, type Point } from "./shape";

/*
 * Arranges parts on sheets. One arrangement puts the parts down one at a time,
 * each where it keeps the used end of the sheet shortest. How good that is
 * depends on the order, so the search tries many orders and keeps the best.
 */

/** How far straight pieces may cut the corner of an arc. Arcs of two parts can each be off by this. */
const FLAT = 0.08;
/** How much smaller the inner ring is, so that parts that touch don't count as overlapping. */
const INSET = 0.02;
/** Shorter straight edges aren't worth lining up. */
const MIN_EDGE = 12;
/** About how many cells a sheet is divided into. */
const CELLS = 220_000;

/** A part turned to one angle, with its lower left corner at 0, 0. */
type Turned = {
  key: number;
  part: number;
  angle: number;
  /** Moves the turned part to 0, 0. */
  shift: Point;
  width: number;
  height: number;
  /** How far the middle of its material is from its left side. */
  middle: number;
  rings: Ring[];
  boxes: Bounds[];
  inner: Ring;
  edges: Edge[];
  /** Points so deep inside that if the grid is taken there, the part overlaps another. */
  deep: Point[];
  runs: Runs;
  /** As the part was drawn, or lined up with the sheet, in quarter turns. */
  plain: boolean;
};

type Put = { turned: Turned; x: number; y: number };

/** A hole in a part on the sheet that another part may fit in. */
type Pocket = { solid: Solid; area: number; /** The turned parts that don't fit any more. */ full: Set<number> };

type Sheet = {
  grid: Grid;
  puts: Put[];
  solids: Solid[];
  /** For each of `puts`, its outline and straight edges on the sheet. */
  outlines: Solid[];
  edges: Edge[][];
  /** Smallest first. */
  pockets: Pocket[];
  /** Where to go on looking for each turned part. Everything before it is known to be full. */
  hints: Map<number, { line: number; cell: number } | null>;
  used: number;
  shared: number;
  /** The area of the parts that lie in pockets. */
  pocketed: number;
};

/**
 * One way to arrange everything: the order, and what counts as a good spot.
 * `pack` at 0 keeps the far edge of each part close to the start of the sheet,
 * which suits blocks. At 1 it does so with the middle of the part, which lets
 * brackets and triangles hook into each other.
 */
type Plan = { order: number[]; plain: boolean; pack: number; low: number; share: number };

type Spot = Put & { shared: number; pocketed?: boolean };

type Outcome = { sheets: Sheet[]; cost: number };

/** What a part adds to the score of every spot. */
const lead = ({ width, middle }: Turned, { pack }: Plan) => width * (1 - pack) + middle * pack;

const ringOf = (points: Point[]): Ring => Float64Array.from(points.flatMap(({ x, y }) => [x, y]));

/** The ring with every side moved inward. Keeps the number of points. */
function shrink(ring: Ring, by: number): Ring {
  const count = ring.length / 2;
  const inner = new Float64Array(ring.length);
  for (let i = 0; i < count; i++) {
    const at = (k: number) => 2 * ((i + k + count) % count);
    const [px, py, x, y, nx, ny] = [ring[at(-1)], ring[at(-1) + 1], ring[2 * i], ring[2 * i + 1], ring[at(1)], ring[at(1) + 1]];
    const a = Math.hypot(x - px, y - py) || 1;
    const b = Math.hypot(nx - x, ny - y) || 1;
    // Left of each side is inside, because outlines run counter-clockwise.
    const [ax, ay, bx, by2] = [-(y - py) / a, (x - px) / a, -(ny - y) / b, (nx - x) / b];
    const k = by / Math.max(0.2, 1 + ax * bx + ay * by2);
    inner[2 * i] = x + (ax + bx) * k;
    inner[2 * i + 1] = y + (ay + by2) * k;
  }
  return inner;
}

/** How far the centre of a ring's area is along the sheet. */
function middleOf(ring: Ring): number {
  let area = 0;
  let sum = 0;
  for (let i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
    const slice = ring[j] * ring[i + 1] - ring[i] * ring[j + 1];
    area += slice;
    sum += slice * (ring[j] + ring[i]);
  }
  return sum / (3 * area);
}

/** Up to a dozen points of a ring that are further than `depth` from its edges, spread out. */
function deepPoints(ring: Ring, width: number, height: number, depth: number): Point[] {
  const inside: Point[] = [];
  for (let i = 1; i < 16; i++) {
    for (let j = 1; j < 16; j++) {
      const [x, y] = [(width * i) / 16, (height * j) / 16];
      if (contains(ring, x, y) && distanceTo(ring, x, y) > depth) inside.push({ x, y });
    }
  }
  const chosen: Point[] = [];
  while (chosen.length < 12 && chosen.length < inside.length) {
    const room = (p: Point) => Math.min(...chosen.map((other) => distance(p, other)), Infinity);
    chosen.push(inside.reduce((best, p) => (room(p) > room(best) ? p : best)));
  }
  return chosen;
}

/** The radius of one segment of a loop, or 0 if it is straight. */
function cornerAt(loop: Loop, index: number): number {
  const a = loop[(index + loop.length) % loop.length];
  return a.bulge ? arcOf(a, loop[(index + 1 + loop.length) % loop.length], a.bulge).r : 0;
}

function anglesFor(part: NestPart, turning: NestJob["turning"]): { angle: number; plain: boolean }[] {
  if (turning === "half") return [0, 180].map((angle) => ({ angle, plain: true }));
  const quarters = [0, 90, 180, 270];
  const angles = quarters.map((angle) => ({ angle, plain: true }));
  if (turning === "quarter") return angles;

  const { outer } = part.shape;
  const edges = outer
    .map((a, i) => {
      const b = outer[(i + 1) % outer.length];
      return a.bulge ? null : { length: distance(a, b), angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI };
    })
    .filter((edge) => edge !== null)
    .sort((a, b) => b.length - a.length);
  // Parts drawn at an angle get straightened first, by their longest edge.
  for (const [i, edge] of edges.slice(0, 5).entries()) {
    if (edge.length < edges[0].length * 0.3) break;
    for (const quarter of quarters) angles.push({ angle: quarter - edge.angle, plain: i === 0 });
  }
  for (let angle = 15; angle < 360; angle += 15) if (angle % 90) angles.push({ angle, plain: false });
  return angles;
}

export class Nester {
  private turned: Turned[][];
  private items: number[] = [];
  readonly tooBig: string[] = [];
  private cell: number;
  private length: number;
  private width: number;
  private gap: number;
  private areas: number[];
  /** The narrowest any part gets. */
  private smallest: number;
  /** The least length the parts can take up, if they filled the sheet completely. */
  private floor = 0;
  best: Outcome | null = null;
  tried = 0;

  private job: NestJob;
  private random: () => number;

  constructor(job: NestJob, random: () => number = Math.random) {
    this.job = job;
    this.random = random;
    this.length = job.sheet.length - 2 * job.margin;
    this.width = job.sheet.width - 2 * job.margin;
    this.gap = job.gap + 2 * FLAT;
    this.cell = Math.min(4, Math.max(0.4, Math.sqrt((this.length * this.width) / CELLS)));
    this.areas = job.parts.map((part) => shapeArea(part.shape));
    let key = 0;
    this.turned = job.parts.map((part, index) => {
      const fits = this.turnAll(part, index, () => key++);
      if (!fits.length) this.tooBig.push(part.id);
      else for (let i = 0; i < part.quantity; i++) this.items.push(index);
      return fits;
    });
    this.smallest = Math.min(...this.turned.flat().map(({ width, height }) => Math.min(width, height)));
    const area = this.items.reduce((sum, part) => sum + this.areas[part], 0);
    this.floor = Math.max(
      area / Math.max(1, this.width),
      ...this.items.map((part) => Math.min(...this.turned[part].map(({ width }) => width))),
    );
  }

  get count() {
    return this.items.length;
  }

  private turnAll(part: NestPart, index: number, nextKey: () => number): Turned[] {
    const loops = [part.shape.outer, ...(this.job.useHoles ? part.shape.holes : [])];
    const seen = new Set<string>();
    return anglesFor(part, this.job.turning).flatMap(({ angle, plain }): Turned[] => {
      const placed = loops.map((loop) => placeLoop(loop, { angle, x: 0, y: 0 }));
      const box = loopBox(placed[0]);
      const width = box.maxX - box.minX;
      const height = box.maxY - box.minY;
      if (width > this.length + 1e-6 || height > this.width + 1e-6) return [];
      const shift = { x: -box.minX, y: -box.minY };
      const rings = placed.map((loop) =>
        ringOf(flatten(loop, FLAT).map(({ x, y }) => ({ x: x + shift.x, y: y + shift.y }))),
      );
      // A square looks the same after a quarter turn, so it only needs one of them.
      const name = placed
        .map((loop) =>
          loop.map((v) => `${(v.x + shift.x).toFixed(1)},${(v.y + shift.y).toFixed(1)}`).sort().join(" "),
        )
        .join("|");
      if (seen.has(name)) return [];
      seen.add(name);

      const outer = placed[0];
      const edges = outer.flatMap((a, i): Edge[] => {
        const b = outer[(i + 1) % outer.length];
        const length = distance(a, b);
        if (a.bulge || length < MIN_EDGE) return [];
        return [{
          ax: a.x + shift.x, ay: a.y + shift.y, bx: b.x + shift.x, by: b.y + shift.y,
          ux: (b.x - a.x) / length, uy: (b.y - a.y) / length, length,
          curve: Math.max(cornerAt(outer, i - 1), cornerAt(outer, i + 1)),
        }];
      });
      return [{
        key: nextKey(), part: index, angle, shift, width, height, rings, edges, plain,
        middle: middleOf(rings[0]),
        boxes: rings.map(boundsOf),
        inner: shrink(rings[0], INSET),
        deep: this.job.shareCuts ? deepPoints(rings[0], width, height, this.gap + 2 * this.cell) : [],
        runs: runsOf(rings, this.cell),
      }];
    });
  }

  private newSheet(): Sheet {
    return {
      pockets: [], pocketed: 0,
      grid: new Grid(this.length, this.width, this.cell),
      puts: [], solids: [], outlines: [], edges: [], hints: new Map(), used: 0, shared: 0,
    };
  }

  /** Pushes a part towards the start of the sheet and then down, as far as it goes. */
  private settle(turned: Turned, sheet: Sheet, x: number, y: number): [number, number] {
    for (let round = 0; round < 4; round++) {
      let moved = 0;
      for (const [dx, dy] of [[-1, 0], [0, -1]]) {
        let way = dx ? x : y;
        for (let i = 0; i < turned.rings.length && way > 0; i++) {
          way = slide(turned.rings[i], turned.boxes[i], x, y, dx, dy, way, sheet.solids, this.gap);
        }
        // Back off by a hair, so rounding never leaves parts too close.
        way = way === (dx ? x : y) ? way : Math.max(0, way - 1e-4);
        x += dx * way;
        y += dy * way;
        moved += way;
      }
      if (moved < 0.05) break;
    }
    return [x, y];
  }

  private sharedAt(turned: Turned, sheet: Sheet, x: number, y: number) {
    const pieces: Shared[] = [];
    let length = 0;
    const edges = turned.edges.map((e) => ({ ...e, ax: e.ax + x, ay: e.ay + y, bx: e.bx + x, by: e.by + y }));
    sheet.outlines.forEach(({ box }, i) => {
      if (box.minX > x + turned.width + 1 || box.maxX < x - 1 || box.minY > y + turned.height + 1 || box.maxY < y - 1) return;
      for (const theirs of sheet.edges[i]) {
        for (const ours of edges) {
          const piece = overlap(theirs, ours);
          if (!piece) continue;
          pieces.push([...piece, Math.max(theirs.curve ?? 0, ours.curve ?? 0)]);
          length += Math.hypot(piece[2] - piece[0], piece[3] - piece[1]);
        }
      }
    });
    return { pieces, length };
  }

  /** Whether a part can lie exactly here, touching others only along shared edges. */
  private fits(turned: Turned, sheet: Sheet, x: number, y: number, pieces: Shared[]) {
    const { gap } = this;
    const touches = (box: Bounds) =>
      box.minX - gap < x + turned.width && box.maxX + gap > x && box.minY - gap < y + turned.height && box.maxY + gap > y;
    return sheet.outlines.every(
      (solid) => !touches(solid.box) || mayTouch(turned.rings[0], turned.inner, x, y, solid, pieces, gap),
    );
  }

  /** A spot in the smallest pocket that has room. Material in a pocket is waste otherwise, so these go first. */
  private pocketSpot(part: number, sheet: Sheet): Spot | null {
    const { cell } = this;
    for (const { solid, full } of sheet.pockets) {
      const { minX, minY, maxX, maxY } = solid.box;
      for (const turned of this.turned[part]) {
        if (full.has(turned.key)) continue;
        const firstCell = Math.ceil(minY / cell);
        const found = sheet.grid.find(
          turned.runs,
          { line: Math.ceil(minX / cell), cell: firstCell },
          Math.floor((maxX - turned.width) / cell),
          Math.floor((maxY - turned.height) / cell),
          firstCell,
        );
        const [x, y] = found ? [found.line * cell, found.cell * cell] : [0, 0];
        // Beside a pocket with a bend in it there can be free sheet that isn't in the pocket.
        if (!found || !contains(solid.ring, x + turned.rings[0][0], y + turned.rings[0][1])) {
          full.add(turned.key);
          continue;
        }
        const [settledX, settledY] = this.settle(turned, sheet, x, y);
        return { turned, x: settledX, y: settledY, shared: 0, pocketed: true };
      }
    }
    return null;
  }

  /** The best spot on this sheet for one more of a part. */
  private spot(part: number, sheet: Sheet, plan: Plan): Spot | null {
    const pocket = this.pocketSpot(part, sheet);
    if (pocket) return pocket;
    let best: Spot | null = null;
    let bestScore = Infinity;
    const { cell } = this;
    for (const turned of this.turned[part]) {
      if (plan.plain && !turned.plain) continue;
      const hint = sheet.hints.get(turned.key);
      if (hint === null) continue;
      const fullLine = Math.floor((this.length - turned.width) / cell + 1e-9);
      // No use looking where the part would stick out further than the best spot so far.
      const lastLine = Math.min(fullLine, Math.ceil((bestScore - lead(turned, plan)) / cell) + 2);
      const found = sheet.grid.find(
        turned.runs,
        hint ?? { line: 0, cell: 0 },
        lastLine,
        Math.floor((this.width - turned.height) / cell + 1e-9),
      );
      if (!found) {
        sheet.hints.set(turned.key, lastLine === fullLine ? null : { line: Math.max(hint?.line ?? 0, lastLine + 1), cell: 0 });
        continue;
      }
      sheet.hints.set(turned.key, found);
      const [x, y] = this.settle(turned, sheet, found.line * cell, found.cell * cell);
      const score = x + lead(turned, plan) + plan.low * y;
      if (score < bestScore) {
        bestScore = score;
        best = { turned, x, y, shared: 0 };
      }
    }
    if (!this.job.shareCuts || !sheet.puts.length) return best;

    for (const turned of this.turned[part]) {
      if ((plan.plain && !turned.plain) || !turned.edges.length) continue;
      const reach = plan.share * turned.edges.reduce((sum, edge) => sum + edge.length, 0);
      const maxX = this.length - turned.width + 1e-6;
      const maxY = this.width - turned.height + 1e-6;
      for (const theirs of sheet.edges) {
        for (const a of theirs) {
          for (const b of turned.edges) {
            if (a.ux * b.ux + a.uy * b.uy > -0.9999999) continue;
            // Start to end, or end to start.
            for (let end = 0; end < 2; end++) {
              let x = end ? a.bx - b.ax : a.ax - b.bx;
              let y = end ? a.by - b.ay : a.ay - b.by;
              if (x < -1e-6 || y < -1e-6 || x > maxX || y > maxY) continue;
              x = Math.max(0, x);
              y = Math.max(0, y);
              const rough = x + lead(turned, plan) + plan.low * y;
              if (rough - reach >= bestScore) continue;
              if (turned.deep.some((p) => sheet.grid.has(x + p.x, y + p.y))) continue;
              const shared = this.sharedAt(turned, sheet, x, y);
              const score = rough - plan.share * shared.length;
              if (score >= bestScore || !shared.length || !this.fits(turned, sheet, x, y, shared.pieces)) continue;
              bestScore = score;
              best = { turned, x, y, shared: shared.length };
            }
          }
        }
      }
    }
    return best;
  }

  private put(sheet: Sheet, { turned, x, y, shared, pocketed }: Spot) {
    sheet.puts.push({ turned, x, y });
    sheet.used = Math.max(sheet.used, x + turned.width);
    sheet.shared += shared;
    if (pocketed) sheet.pocketed += this.areas[turned.part];
    sheet.grid.add(turned.rings, x, y, this.gap);
    turned.rings.forEach((ring, i) => {
      const moved = ring.map((value, k) => value + (k % 2 ? y : x));
      const solid = { ring: moved, box: boundsOf(moved) };
      sheet.solids.push(solid);
      if (i === 0) sheet.outlines.push(solid);
      else {
        const { minX, minY, maxX, maxY } = solid.box;
        const area = (maxX - minX) * (maxY - minY);
        // Screw holes are never worth a look.
        if (Math.min(maxX - minX, maxY - minY) > this.smallest) sheet.pockets.push({ solid, area, full: new Set() });
      }
    });
    sheet.pockets.sort((a, b) => a.area - b.area);
    sheet.edges.push(
      turned.edges.map((e) => ({ ...e, ax: e.ax + x, ay: e.ay + y, bx: e.bx + x, by: e.by + y })),
    );
  }

  private run(plan: Plan): Outcome {
    const sheets: Sheet[] = [];
    for (const part of plan.order) {
      let placed = false;
      for (const sheet of sheets) {
        const spot = this.spot(part, sheet, plan);
        if (!spot) continue;
        this.put(sheet, spot);
        placed = true;
        break;
      }
      if (placed) continue;
      const sheet = this.newSheet();
      const spot = this.spot(part, sheet, plan);
      // Every part left in the order fits on an empty sheet, give or take a rounding error.
      if (!spot) continue;
      sheets.push(sheet);
      this.put(sheet, spot);
    }
    const last = sheets[sheets.length - 1];
    const shared = sheets.reduce((sum, sheet) => sum + sheet.shared, 0);
    const pocketed = sheets.reduce((sum, sheet) => sum + sheet.pocketed, 0);
    // Material first. Between two that use the same, the one that leaves fewer pockets empty and has less to cut.
    const cost = last
      ? (sheets.length - 1) * this.length + last.used - (pocketed / this.width) * 0.3 - shared * 0.01
      : 0;
    return { sheets, cost };
  }

  private plans(): Plan[] {
    const size = this.turned.map((list) => list[0] ?? { width: 0, height: 0 });
    const orders = [
      (part: number) => this.areas[part],
      (part: number) => Math.max(size[part].width, size[part].height),
      (part: number) => size[part].width * size[part].height,
      (part: number) => Math.min(size[part].width, size[part].height),
    ].map((value) => [...this.items].sort((a, b) => value(b) - value(a) || a - b));
    const plans: Plan[] = [];
    for (const plain of this.job.turning === "any" ? [true, false] : [true]) {
      for (const order of orders) plans.push({ order, plain, pack: 0, low: 0.02, share: 0.1 });
      for (const pack of [0.5, 1]) {
        plans.push({ order: orders[0], plain, pack, low: 0.02, share: 0.1 });
        plans.push({ order: orders[1], plain, pack, low: 0.15, share: 0.03 });
      }
    }
    return plans;
  }

  /**
   * Keeps looking for a better arrangement. Each step is one try, so the caller
   * decides when to stop. Ends by itself when nothing better is possible.
   */
  *search(): Generator<boolean, void> {
    if (!this.items.length) return;
    let current: { plan: Plan; cost: number } | null = null;
    const attempt = (plan: Plan) => {
      const outcome = this.run(plan);
      this.tried++;
      const better = !this.best || outcome.cost < this.best.cost - 1e-6;
      if (better) this.best = outcome;
      return { outcome, better };
    };
    for (const plan of this.plans()) {
      const { outcome, better } = attempt(plan);
      if (!current || outcome.cost < current.cost) current = { plan, cost: outcome.cost };
      yield better;
      if (this.isPerfect()) return;
    }
    if (!current || (this.items.length === 1 && !this.job.shareCuts)) return;

    // Small changes to the best order so far. Now and then a slightly worse one is kept, to get out of a rut.
    const { random } = this;
    for (let step = 1; ; step++) {
      const order = [...current.plan.order];
      for (let swaps = 1 + Math.floor(random() * 3); swaps > 0; swaps--) {
        const from = Math.floor(random() * order.length);
        const to = Math.floor(random() * order.length);
        if (random() < 0.5) [order[from], order[to]] = [order[to], order[from]];
        else order.splice(to, 0, ...order.splice(from, 1));
      }
      const plan: Plan = {
        order,
        plain: this.job.turning !== "any" || random() < (current.plan.plain ? 0.7 : 0.2),
        pack: random() < 0.15 ? Math.floor(random() * 5) / 4 : current.plan.pack,
        low: random() < 0.15 ? [0, 0.02, 0.05, 0.15, 0.4][Math.floor(random() * 5)] : current.plan.low,
        share: random() < 0.15 ? [0.01, 0.03, 0.1, 0.25][Math.floor(random() * 4)] : current.plan.share,
      };
      const { outcome, better } = attempt(plan);
      const heat = (this.length * 0.01) / (1 + step / 60);
      if (outcome.cost < current.cost || random() < Math.exp((current.cost - outcome.cost) / heat)) {
        current = { plan, cost: outcome.cost };
      }
      yield better;
      if (this.isPerfect()) return;
    }
  }

  private isPerfect() {
    const sheets = this.best?.sheets ?? [];
    // With pockets on the sheet, the same length can still leave more of it free.
    return (
      !this.job.shareCuts && sheets.length === 1 && !sheets[0].pockets.length && sheets[0].used <= this.floor + 0.05
    );
  }

  result(): NestResult {
    const { margin } = this.job;
    const sheets = this.best?.sheets ?? [];
    return {
      tooBig: this.tooBig,
      shared: sheets.reduce((sum, sheet) => sum + sheet.shared, 0),
      sheets: sheets.map((sheet) => ({
        used: margin + sheet.used,
        placements: sheet.puts.map(({ turned, x, y }) => ({
          partId: this.job.parts[turned.part].id,
          pose: { angle: turned.angle, x: x + turned.shift.x + margin, y: y + turned.shift.y + margin },
        })),
      })),
    };
  }
}
