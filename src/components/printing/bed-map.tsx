import { useMemo } from "react";
import { EDGE_MARGIN, type Plate } from "@/lib/printing/nest";
import type { Printer } from "@/lib/printing/printers";
import { reach, type Solid } from "@/lib/printing/solid";
import { topView } from "./top-view";

/** The print bed from above, front edge at the bottom. Numbers match the list. */
export function BedMap({
  printer,
  plate,
  solids,
}: {
  printer: Printer;
  plate: Plate | undefined;
  /** By row id, in the order of the list. Rows that can't be made have none. */
  solids: Map<string, Solid | null>;
}) {
  const { width, depth, sideKeepOut = 0, cornerKeepOut } = printer;
  const shapes = useMemo(
    () =>
      new Map(
        [...solids].map(([id, solid], index) => [
          id,
          solid && {
            ...topView(solid),
            label: index + 1,
            text: Math.min(9, reach(solid.rings[0].profile)),
          },
        ]),
      ),
    [solids],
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
            {/* y points up in the model and down in SVG. */}
            <g transform="scale(1 -1)">
              <path
                d={shape.body}
                fillRule="evenodd"
                className="fill-accent-soft stroke-accent"
                strokeWidth={0.5}
              />
              {shape.lines ? (
                <path d={shape.lines} className="fill-none stroke-accent" strokeWidth={0.25} />
              ) : null}
            </g>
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
