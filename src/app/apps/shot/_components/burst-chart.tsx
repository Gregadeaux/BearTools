import { RPM } from "../_lib/units";

const WIDTH = 320;
const HEIGHT = 120;
const LEFT = 44;
const RIGHT = 8;
const TOP = 10;
const BOTTOM = 22;

/**
 * Flywheel speed as each ball of a burst leaves, against the band of speeds that
 * still score. A dot outside the band is a miss.
 */
export function BurstChart({
  burst,
  slowest,
  fastest,
}: {
  burst: number[];
  slowest: number;
  fastest: number;
}) {
  const low = Math.min(slowest, ...burst);
  const high = Math.max(fastest, ...burst);
  const margin = (high - low) * 0.15 || 1;
  const bottom = low - margin;
  const top = high + margin;
  const x = (index: number) =>
    LEFT + ((index + 0.5) / burst.length) * (WIDTH - LEFT - RIGHT);
  const y = (speed: number) =>
    HEIGHT -
    BOTTOM -
    ((speed - bottom) / (top - bottom)) * (HEIGHT - TOP - BOTTOM);
  const rpm = (speed: number) => Math.round(speed / RPM).toLocaleString();
  const missed = burst.filter((s) => s < slowest || s > fastest).length;

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Flywheel speed for each of ${burst.length} balls fired in a row. ${missed === 0 ? "All stay" : `${missed} fall`} ${missed === 0 ? "inside" : "outside"} the speeds that score.`}
      className="w-full"
    >
      <rect
        x={LEFT}
        y={y(fastest)}
        width={WIDTH - LEFT - RIGHT}
        height={y(slowest) - y(fastest)}
        className="fill-accent-soft"
      />
      {[slowest, fastest].map((speed) => (
        <text
          key={speed}
          x={LEFT - 6}
          y={y(speed) + 3.5}
          textAnchor="end"
          className="fill-muted-foreground text-[10px] tabular-nums"
        >
          {rpm(speed)}
        </text>
      ))}
      <polyline
        points={burst
          .map((speed, index) => `${x(index)},${y(speed)}`)
          .join(" ")}
        fill="none"
        className="stroke-muted-foreground"
        strokeWidth={1}
        opacity={0.5}
      />
      {burst.map((speed, index) => {
        const scores = speed >= slowest && speed <= fastest;
        return (
          <g key={index}>
            <circle
              cx={x(index)}
              cy={y(speed)}
              r={4.5}
              className={`stroke-background ${scores ? "fill-accent" : "fill-destructive"}`}
              strokeWidth={2}
            >
              <title>{`Ball ${index + 1}: ${rpm(speed)} RPM${scores ? "" : ", outside the scoring speeds"}`}</title>
            </circle>
            <text
              x={x(index)}
              y={HEIGHT - 6}
              textAnchor="middle"
              className="fill-muted-foreground text-[10px]"
            >
              {index + 1}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
