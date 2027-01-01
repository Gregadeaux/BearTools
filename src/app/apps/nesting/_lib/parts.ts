import { readDxf, type DxfUnit } from "./dxf-read";
import { readStep } from "./step-read";
import type { Shape } from "./shape";

/** One line of the parts list. */
export type PartRow = {
  id: string;
  name: string;
  /** In millimetres, as drawn. */
  shape: Shape;
  quantity: number;
  /** Whether it goes on the sheet now. */
  included: boolean;
  material: string | null;
  /** In millimetres. */
  thickness: number | null;
  /** The unit that was guessed, when the file didn't say. */
  guessed: DxfUnit | null;
  warnings: string[];
  /** Its page in BearParts. */
  page: string | null;
};

export type FileFacts = {
  quantity?: number;
  material?: string | null;
  thickness?: number | null;
  unit?: DxfUnit;
  page?: string;
};

export const ACCEPT = [".dxf", ".step", ".stp"];
export const MAX_FILE_BYTES = 40_000_000;
/** Each part can be cut this many times, and all of them together. */
export const MAX_EACH = 200;
export const MAX_TOTAL = 500;

/** Reads a file into parts. One file can hold several. Throws an Error a person can read. */
export function readParts(fileName: string, text: string, facts: FileFacts = {}): PartRow[] {
  const isDxf = /\.dxf$/i.test(fileName);
  if (!isDxf && !/\.(step|stp)$/i.test(fileName)) throw new Error("Only DXF and STEP files can be nested.");
  const name = fileName.replace(/\.\w+$/, "");

  const dxf = isDxf ? readDxf(text, facts.unit) : null;
  const found = dxf
    ? dxf.shapes.map((shape) => ({ shape, thickness: null, warnings: dxf.warnings }))
    : readStep(text);
  return found.map(({ shape, thickness, warnings }, i) => ({
    id: crypto.randomUUID(),
    name: found.length > 1 ? `${name} (${i + 1} of ${found.length})` : name,
    shape,
    quantity: Math.min(MAX_EACH, Math.max(1, facts.quantity ?? 1)),
    included: true,
    material: facts.material?.trim() || null,
    thickness: facts.thickness ?? thickness,
    guessed: dxf?.guessed ? dxf.unit : null,
    warnings,
    page: facts.page ?? null,
  }));
}

/** Parts that can come from the same sheet: one material, one thickness. */
export type Stock = { key: string; material: string | null; thickness: number | null; count: number };

const stockKey = ({ material, thickness }: Pick<PartRow, "material" | "thickness">) =>
  `${material?.toLowerCase() ?? ""}|${thickness === null ? "" : thickness.toFixed(1)}`;

export function stocksOf(rows: PartRow[]): Stock[] {
  const stocks = new Map<string, Stock>();
  for (const row of rows) {
    const key = stockKey(row);
    const stock = stocks.get(key) ?? { key, material: row.material, thickness: row.thickness, count: 0 };
    stock.count += row.quantity;
    stocks.set(key, stock);
  }
  return [...stocks.values()];
}

/** Includes only the parts for one stock, or all of them. */
export const includeStock = (rows: PartRow[], key: string | null): PartRow[] =>
  rows.map((row) => ({ ...row, included: key === null || stockKey(row) === key }));

/** Whether parts ask for different sheets. A part that doesn't say what it needs fits any. */
export function isMixed(rows: PartRow[]): boolean {
  const materials = new Set(rows.flatMap(({ material }) => (material ? [material.toLowerCase()] : [])));
  const thicknesses = new Set(rows.flatMap(({ thickness }) => (thickness === null ? [] : [thickness.toFixed(1)])));
  return materials.size > 1 || thicknesses.size > 1;
}
