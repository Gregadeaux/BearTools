import { LAYERS, type Path, type SheetCuts } from "./cuts";
import { arcOf, circleDiameter } from "./shape";

/** Writes a sheet as a DXF. The old R12 format, because every laser and CAM program reads it. */

const COLORS = [6, 1, 3, 5];
const SHEET_LAYER = "SHEET";

export function writeDxf(
  cuts: SheetCuts,
  unit: "in" | "mm",
  /** Draws the edge of the material too, on its own layer. */
  sheet: { length: number; width: number } | null,
): string {
  const scale = unit === "in" ? 1 / 25.4 : 1;
  const out: (string | number)[] = [];
  const size = (mm: number) => {
    const value = (mm * scale).toFixed(6);
    return Number(value) === 0 ? "0.0" : value;
  };
  const point = (x: number, y: number, extra = 0) => [10 + extra, size(x), 20 + extra, size(y), 30 + extra, "0.0"];

  const layers = [...LAYERS.map((name, i) => [name, COLORS[i]] as const), ...(sheet ? [[SHEET_LAYER, 8] as const] : [])];
  out.push(
    0, "SECTION", 2, "HEADER",
    9, "$ACADVER", 1, "AC1009",
    9, "$INSUNITS", 70, unit === "in" ? 1 : 4,
    9, "$MEASUREMENT", 70, unit === "in" ? 0 : 1,
    0, "ENDSEC",
    0, "SECTION", 2, "TABLES",
    0, "TABLE", 2, "LTYPE", 70, 1,
    0, "LTYPE", 2, "CONTINUOUS", 70, 0, 3, "Solid line", 72, 65, 73, 0, 40, "0.0",
    0, "ENDTAB",
    0, "TABLE", 2, "LAYER", 70, layers.length,
  );
  for (const [name, color] of layers) out.push(0, "LAYER", 2, name, 70, 0, 62, color, 6, "CONTINUOUS");
  out.push(0, "ENDTAB", 0, "ENDSEC", 0, "SECTION", 2, "ENTITIES");

  const write = (layer: string, { points, closed }: Path) => {
    const diameter = closed ? circleDiameter(points) : null;
    if (diameter) {
      const { cx, cy } = arcOf(points[0], points[1], points[0].bulge);
      out.push(0, "CIRCLE", 8, layer, ...point(cx, cy), 40, size(diameter / 2));
    } else if (points.length === 2 && !closed && !points[0].bulge) {
      out.push(0, "LINE", 8, layer, ...point(points[0].x, points[0].y), ...point(points[1].x, points[1].y, 1));
    } else {
      out.push(0, "POLYLINE", 8, layer, 66, 1, ...point(0, 0), 70, closed ? 1 : 0);
      for (const { x, y, bulge } of points) {
        out.push(0, "VERTEX", 8, layer, ...point(x, y));
        if (bulge) out.push(42, bulge.toFixed(9));
      }
      out.push(0, "SEQEND", 8, layer);
    }
  };
  if (sheet) {
    const { length, width } = sheet;
    const corners = [[0, 0], [length, 0], [length, width], [0, width]];
    write(SHEET_LAYER, { points: corners.map(([x, y]) => ({ x, y, bulge: 0 })), closed: true });
  }
  for (const { layer, path } of cuts.paths) write(layer, path);
  out.push(0, "ENDSEC", 0, "EOF");
  return `${out.join("\r\n")}\r\n`;
}
