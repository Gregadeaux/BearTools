import { EDGE_MARGIN, type Plate, type Row } from "../_lib/nest";
import type { Printer } from "../_lib/printers";
import { boreOutline } from "../_lib/spacer";
import { spacerPath } from "./outline-path";

/** The print bed from above, front edge at the bottom. Numbers match the list. */
export function BedMap({
  printer,
  plate,
  rows,
}: {
  printer: Printer;
  plate: Plate | undefined;
  rows: Row[];
}) {
  const { width, depth, sideKeepOut = 0, cornerKeepOut } = printer;
  const shapes = new Map(
    rows.map((row, index) => [
      row.id,
      {
        d: spacerPath(row.spacer),
        label: index + 1,
        text: Math.min(9, boreOutline(row.spacer).inradius * 1.1),
      },
    ]),
  );
  const count = plate?.placements.length ?? 0;
  return (
    <svg
      viewBox={`-1 -1 ${width + 2} ${depth + 2}`}
      role="img"
      aria-label={`${printer.name} bed, ${width} by ${depth} mm, with ${count} ${count === 1 ? "part" : "parts"}.`}
      className="w-full"
    >
      <rect width={width} height={depth} rx={4} className="fill-muted stroke-border" />
      <rect
        x={Math.max(EDGE_MARGIN, sideKeepOut)}
        y={EDGE_MARGIN}
        width={width - 2 * Math.max(EDGE_MARGIN, sideKeepOut)}
        height={depth - 2 * EDGE_MARGIN}
        className="fill-background stroke-border"
        strokeWidth={0.5}
        strokeDasharray="3 2"
      />
      {cornerKeepOut ? (
        <rect
          y={depth - cornerKeepOut.depth}
          width={cornerKeepOut.width}
          height={cornerKeepOut.depth}
          className="fill-border"
        />
      ) : null}
      {plate?.placements.map(({ rowId, x, y }, index) => {
        const shape = shapes.get(rowId);
        if (!shape) return null;
        return (
          <g key={index} transform={`translate(${x} ${depth - y})`}>
            <path
              d={shape.d}
              fillRule="evenodd"
              className="fill-accent-soft stroke-accent"
              strokeWidth={0.5}
            />
            <text
              textAnchor="middle"
              dominantBaseline="central"
              fontSize={shape.text}
              className="fill-foreground font-medium"
            >
              {shape.label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
