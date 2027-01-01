import type { Point } from "@/lib/printing/solid";

/*
 * Blocky digits on a grid of 3 by 5 squares. Every stroke is one square wide, so
 * at a given height they are as bold as they can be, which is what prints best.
 */
const GLYPHS: Record<string, string[]> = {
  "0": ["###", "#.#", "#.#", "#.#", "###"],
  "1": ["##.", ".#.", ".#.", ".#.", "###"],
  "2": ["###", "..#", "###", "#..", "###"],
  "3": ["###", "..#", "###", "..#", "###"],
  "4": ["#.#", "#.#", "###", "..#", "..#"],
  "5": ["###", "#..", "###", "..#", "###"],
  "6": ["###", "#..", "###", "#.#", "###"],
  "7": ["###", "..#", "..#", "..#", "..#"],
  "8": ["###", "#.#", "###", "#.#", "###"],
  "9": ["###", "#.#", "###", "..#", "###"],
  T: ["###", ".#.", ".#.", ".#.", ".#."],
};

export const GLYPH = { width: 3, height: 5, space: 1 };

/** How much of a square is cut off each corner. */
const CHAMFER = 0.28;

export type Glyph = { outline: Point[]; islands: Point[][] };

/** The glyph's outlines, in squares, from its bottom left corner. All go counter-clockwise. */
export function glyph(letter: string): Glyph {
  const rows = GLYPHS[letter];
  const filled = (x: number, y: number) => rows[GLYPH.height - 1 - y]?.[x] === "#";

  // Walk along every border between a filled and an empty square, filled side on the left.
  const next = new Map<string, Point>();
  const key = ({ x, y }: Point) => `${x},${y}`;
  for (let x = 0; x < GLYPH.width; x++) {
    for (let y = 0; y < GLYPH.height; y++) {
      if (!filled(x, y)) continue;
      if (!filled(x, y - 1)) next.set(key({ x, y }), { x: x + 1, y });
      if (!filled(x + 1, y)) next.set(key({ x: x + 1, y }), { x: x + 1, y: y + 1 });
      if (!filled(x, y + 1)) next.set(key({ x: x + 1, y: y + 1 }), { x, y: y + 1 });
      if (!filled(x - 1, y)) next.set(key({ x, y: y + 1 }), { x, y });
    }
  }
  const loops: Point[][] = [];
  while (next.size) {
    const loop: Point[] = [];
    let at: string = next.keys().next().value ?? "";
    for (let to = next.get(at); to; to = next.get(at)) {
      next.delete(at);
      loop.push(to);
      at = key(to);
    }
    loops.push(loop);
  }

  const area = (loop: Point[]) =>
    loop.reduce((sum, p, i) => {
      const q = loop[(i + 1) % loop.length];
      return sum + p.x * q.y - q.x * p.y;
    }, 0);
  const smooth = (loop: Point[]) =>
    loop.flatMap((p, i) => {
      const a = loop[(i + loop.length - 1) % loop.length], b = loop[(i + 1) % loop.length];
      if ((p.x - a.x) * (b.y - p.y) === (p.y - a.y) * (b.x - p.x)) return [];
      return [
        { x: p.x + (a.x - p.x) * CHAMFER, y: p.y + (a.y - p.y) * CHAMFER },
        { x: p.x + (b.x - p.x) * CHAMFER, y: p.y + (b.y - p.y) * CHAMFER },
      ];
    });
  return {
    outline: smooth(loops.find((loop) => area(loop) > 0) ?? []),
    islands: loops.filter((loop) => area(loop) < 0).map((loop) => smooth(loop).reverse()),
  };
}
