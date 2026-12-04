"use client";

import { useState, type MouseEvent } from "react";
import {
  batteryLabel,
  formatDay,
  formatDayAndTime,
  formatValue,
  METRICS,
  type Metric,
} from "../_lib/format";
import { RESISTANCE_LIMIT, type Battery } from "../_lib/types";

const WIDTH = 640;
const HEIGHT = 210;
const LEFT = 50;
const RIGHT = 14;
const TOP = 20;
const BOTTOM = 26;
const DAY = 24 * 60 * 60 * 1000;

type Point = {
  battery: Battery;
  time: number;
  value: number;
  x: number;
  y: number;
};

/** Round tick values that cover [min, max]. */
function niceTicks(min: number, max: number, count: number) {
  const span = max - min || Math.abs(max) * 0.1 || 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step =
    [1, 2, 2.5, 5, 10].find((factor) => factor * power >= rough)! * power;
  const first = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let tick = first; tick < max + step; tick += step) ticks.push(tick);
  if (ticks.length < 2) ticks.push(first + step);
  return ticks;
}

/**
 * One measure over time, a line per battery. The selected battery is drawn in the
 * app's color and fishy ones in red; the rest stay grey so the eye goes to those.
 */
export function TrendChart({
  batteries,
  metric,
  selectedId,
  onSelect,
}: {
  batteries: Battery[];
  metric: Metric;
  selectedId: number | null;
  onSelect: (batteryId: number) => void;
}) {
  const [hovered, setHovered] = useState<Point | null>(null);

  // Older readings have no charge; they are simply left off that chart.
  const all = batteries.flatMap((battery) =>
    battery.readings.flatMap((reading) => {
      const value = reading[metric];
      return value === null
        ? []
        : [{ battery, time: reading.measuredAt, value }];
    }),
  );

  if (all.length === 0) {
    return (
      <p className="flex h-40 items-center justify-center text-sm text-muted-foreground">
        {metric === "charge" ? "No charge readings yet." : "No readings yet."}
      </p>
    );
  }

  const times = all.map((point) => point.time);
  const values = all.map((point) => point.value);
  let minTime = Math.min(...times);
  let maxTime = Math.max(...times);
  if (maxTime - minTime < DAY) {
    minTime -= DAY / 2;
    maxTime += DAY / 2;
  }
  // The resistance chart always includes the guide line, so "how close" is visible.
  const guide = metric === "resistance" ? RESISTANCE_LIMIT : null;
  const ticks = niceTicks(
    Math.min(...values, guide ?? Infinity),
    Math.max(...values, guide ?? -Infinity),
    4,
  );
  const low = ticks[0];
  const high = ticks[ticks.length - 1];

  const x = (time: number) =>
    LEFT + ((time - minTime) / (maxTime - minTime)) * (WIDTH - LEFT - RIGHT);
  const y = (value: number) =>
    HEIGHT - BOTTOM - ((value - low) / (high - low)) * (HEIGHT - TOP - BOTTOM);

  const points: Point[] = all.map((point) => ({
    ...point,
    x: x(point.time),
    y: y(point.value),
  }));
  const timeTicks = [0, 1, 2, 3].map(
    (index) => minTime + ((maxTime - minTime) * index) / 3,
  );

  function nearest(event: MouseEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * WIDTH;
    const py = ((event.clientY - box.top) / box.height) * HEIGHT;
    let best: Point | null = null;
    let bestDistance = Infinity;
    for (const point of points) {
      const distance = (point.x - px) ** 2 + (point.y - py) ** 2;
      if (distance < bestDistance) {
        best = point;
        bestDistance = distance;
      }
    }
    return best;
  }

  // Grey first, then fishy, then the selected or hovered battery on top.
  const rank = (battery: Battery) =>
    battery.id === hovered?.battery.id || battery.id === selectedId
      ? 2
      : battery.fishy
        ? 1
        : 0;
  const ordered = [...batteries].sort((a, b) => rank(a) - rank(b));

  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        role="img"
        aria-label={`${METRICS[metric].title} of every battery over time. The same numbers are in the battery list below.`}
        className="w-full cursor-pointer touch-none select-none"
        onPointerMove={(event) => setHovered(nearest(event))}
        onPointerLeave={() => setHovered(null)}
        onClick={(event) => {
          const point = nearest(event);
          if (point) onSelect(point.battery.id);
        }}
      >
        {ticks.map((tick) => (
          <g key={tick}>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(tick)}
              y2={y(tick)}
              className="stroke-border"
            />
            <text
              x={LEFT - 8}
              y={y(tick) + 3.5}
              textAnchor="end"
              className="fill-muted-foreground text-[10px] tabular-nums"
            >
              {tick.toFixed(METRICS[metric].digits)}
            </text>
          </g>
        ))}
        {timeTicks.map((tick, index) => (
          <text
            key={index}
            x={x(tick)}
            y={HEIGHT - 8}
            textAnchor={index === 0 ? "start" : index === 3 ? "end" : "middle"}
            className="fill-muted-foreground text-[10px]"
            suppressHydrationWarning
          >
            {formatDay(tick)}
          </text>
        ))}

        {guide !== null ? (
          <g>
            <line
              x1={LEFT}
              x2={WIDTH - RIGHT}
              y1={y(guide)}
              y2={y(guide)}
              className="stroke-muted-foreground"
              strokeDasharray="4 4"
            />
          </g>
        ) : null}

        {ordered.map((battery) => {
          const own = points.filter((point) => point.battery === battery);
          if (own.length === 0) return null;
          const level = rank(battery);
          const emphasised = level === 2;
          // Hovering while another battery is selected must not look like that one.
          const peeked =
            emphasised && selectedId !== null && battery.id !== selectedId;
          const color = peeked
            ? "stroke-foreground"
            : emphasised
              ? "stroke-accent"
              : battery.fishy
                ? "stroke-destructive"
                : "stroke-muted-foreground";
          const fill = peeked
            ? "fill-foreground"
            : emphasised
              ? "fill-accent"
              : battery.fishy
                ? "fill-destructive"
                : "fill-muted-foreground";
          const faded =
            level === 0 && (selectedId !== null || hovered !== null);
          return (
            <g key={battery.id} opacity={faded ? 0.3 : level === 0 ? 0.6 : 1}>
              <polyline
                points={own.map((point) => `${point.x},${point.y}`).join(" ")}
                fill="none"
                className={color}
                strokeWidth={emphasised ? 2 : 1.5}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {own.map((point) => (
                <circle
                  key={point.time}
                  cx={point.x}
                  cy={point.y}
                  r={emphasised ? 4 : 3}
                  className={`${fill} stroke-background`}
                  strokeWidth={emphasised ? 2 : 1}
                />
              ))}
            </g>
          );
        })}

        {/* After the lines, so its halo keeps it readable where they cross. */}
        {guide !== null ? (
          <text
            x={WIDTH - RIGHT}
            y={y(guide) - 5}
            textAnchor="end"
            className="fill-muted-foreground stroke-background text-[10px] [paint-order:stroke]"
            strokeWidth={4}
          >
            Competition guide {guide.toFixed(3)} Ω
          </text>
        ) : null}

        {hovered ? (
          <circle
            cx={hovered.x}
            cy={hovered.y}
            r={6.5}
            fill="none"
            className="stroke-foreground"
            strokeWidth={1.5}
          />
        ) : null}
      </svg>

      {hovered ? (
        <div
          className="pointer-events-none absolute z-10 w-max -translate-x-1/2 -translate-y-full rounded-ui border border-border bg-background px-2.5 py-1.5 text-xs shadow-md"
          style={{
            left: `${Math.min(Math.max((hovered.x / WIDTH) * 100, 12), 88)}%`,
            top: `calc(${(hovered.y / HEIGHT) * 100}% - 12px)`,
          }}
        >
          <p className="text-sm font-semibold tabular-nums">
            {formatValue(metric, hovered.value)}
          </p>
          <p className="text-muted-foreground">
            {batteryLabel(hovered.battery)}
            {hovered.battery.fishy ? " · fishy" : ""}
          </p>
          <p className="text-muted-foreground">
            {formatDayAndTime(hovered.time)}
          </p>
        </div>
      ) : null}
    </div>
  );
}
