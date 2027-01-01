import { useMemo } from "react";
import { formatLength, type Unit } from "@/lib/printing/units";
import type { SheetCuts } from "../_lib/cuts";
import type { NestJob, NestSheet } from "../_lib/job";
import { placeShape, turn, type Shape } from "../_lib/shape";
import { labelSpot, shapePath } from "./drawing";

/** One sheet seen from above, drawn to scale. */
export function SheetMap({
  job,
  sheet,
  cuts,
  names,
  unit,
}: {
  job: NestJob;
  sheet: NestSheet;
  cuts: SheetCuts;
  /** The number and name of each part in the list. */
  names: Map<string, { number: number; name: string }>;
  unit: Unit;
}) {
  const { length, width } = job.sheet;
  const shapes = useMemo(
    () => new Map(job.parts.map(({ id, shape }): [string, { shape: Shape; spot: ReturnType<typeof labelSpot> }] => [id, { shape, spot: labelSpot(shape) }])),
    [job],
  );
  const edge = Math.max(length, width) * 0.004;
  const left = length - sheet.used;

  return (
    <svg
      viewBox={`${-edge} ${-edge} ${length + 2 * edge} ${width + 2 * edge}`}
      role="img"
      aria-label={`${sheet.placements.length} parts on a sheet of ${formatLength(length, unit)} by ${formatLength(width, unit)}. ${formatLength(sheet.used, unit)} of its length is used.`}
      className="block max-h-[70vh] w-full"
    >
      <rect width={length} height={width} className="fill-muted stroke-border" strokeWidth={edge} />
      {job.margin > 0 ? (
        <rect
          x={job.margin}
          y={job.margin}
          width={length - 2 * job.margin}
          height={width - 2 * job.margin}
          className="fill-none stroke-border"
          strokeDasharray={`${edge * 3} ${edge * 3}`}
          strokeWidth={edge / 2}
        />
      ) : null}
      {sheet.placements.map(({ partId, pose }, i) => {
        const part = shapes.get(partId);
        const label = names.get(partId);
        if (!part) return null;
        const { cos, sin } = turn(pose.angle);
        const { spot } = part;
        const x = spot.x * cos - spot.y * sin + pose.x;
        const y = spot.x * sin + spot.y * cos + pose.y;
        const size = Math.min(spot.room * 1.3, width * 0.06);
        return (
          <g key={i}>
            <title>{label?.name}</title>
            <path
              d={shapePath(placeShape(part.shape, pose), width)}
              fillRule="evenodd"
              className="fill-accent-soft stroke-accent"
              strokeWidth={1.25}
              vectorEffect="non-scaling-stroke"
            />
            {label && size > width * 0.012 ? (
              <text x={x} y={width - y} fontSize={size} textAnchor="middle" dominantBaseline="central" className="fill-accent font-semibold">
                {label.number}
              </text>
            ) : null}
          </g>
        );
      })}
      {cuts.shared.map(([a, b], i) => (
        <line
          key={i}
          x1={a.x}
          y1={width - a.y}
          x2={b.x}
          y2={width - b.y}
          className="stroke-primary"
          strokeWidth={3}
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      ))}
      {left > length * 0.12 ? (
        <>
          <line
            x1={sheet.used}
            x2={sheet.used}
            y2={width}
            className="stroke-muted-foreground"
            strokeDasharray="6 6"
            vectorEffect="non-scaling-stroke"
          />
          <text
            x={sheet.used + left / 2}
            y={width / 2}
            fontSize={Math.min(left * 0.11, width * 0.07)}
            textAnchor="middle"
            dominantBaseline="central"
            className="fill-muted-foreground"
          >
            {formatLength(left, unit)} left
          </text>
        </>
      ) : null}
    </svg>
  );
}
