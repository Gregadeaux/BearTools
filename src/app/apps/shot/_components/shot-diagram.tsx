import type { Ball, Flight, Goal } from "../_lib/flight";
import type { Shooter } from "../_lib/shooter";
import { FOOT, INCH } from "../_lib/units";

const WIDTH = 640;
const HEIGHT = 340;
const PAD = { left: 16, right: 16, top: 16, bottom: 34 };

/**
 * Side view, drawn to scale: the shooter on the left, the goal on the right, the
 * ideal shot as a bold arc and a sample of imperfect shots as faint ones.
 */
export function ShotDiagram({
  ball,
  shooter,
  goal,
  ideal,
  sample,
}: {
  ball: Ball;
  shooter: Shooter;
  goal: Goal;
  ideal: Flight | null;
  sample: Flight[];
}) {
  const half = goal.opening / 2;
  const rim = 0.25;
  const xMin = -0.75;
  const xMax = goal.distance + (goal.kind === "top" ? half + rim : 0) + 0.45;
  const goalTop = goal.kind === "top" ? goal.height : goal.height + half + rim;
  const yMax =
    Math.max(
      goalTop,
      ideal?.apex ?? 0,
      shooter.height,
      ...sample.map((f) => f.apex),
    ) +
    ball.diameter / 2 +
    0.25;

  const scale = Math.min(
    (WIDTH - PAD.left - PAD.right) / (xMax - xMin),
    (HEIGHT - PAD.top - PAD.bottom) / yMax,
  );
  const floor = HEIGHT - PAD.bottom;
  const x = (metres: number) => PAD.left + (metres - xMin) * scale;
  const y = (metres: number) => floor - metres * scale;
  const line = (flight: Flight) =>
    flight.path
      .map(([px, py]) => `${x(px).toFixed(1)},${y(py).toFixed(1)}`)
      .join(" ");

  const ballRadius = (ball.diameter / 2) * scale;
  const wheelRadius = (shooter.wheelDiameter / 2) * scale;
  // The flywheel sits under and behind the ball, at a right angle to the way it leaves.
  const reach = ball.diameter / 2 + shooter.wheelDiameter / 2;
  const wheelX = Math.sin(shooter.angle) * reach;
  const wheelY = shooter.height - Math.cos(shooter.angle) * reach;
  const last = ideal?.path.at(-1);

  const feet = Number((goal.distance / FOOT).toFixed(1));
  const goalInches = Math.round(goal.height / INCH);

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={`Side view of the shot: the goal is ${feet} feet away and ${goalInches} inches high.`}
      className="w-full"
    >
      <defs>
        <clipPath id="shot-field">
          <rect x={0} y={0} width={WIDTH} height={floor} />
        </clipPath>
      </defs>

      {/* Goal */}
      {goal.kind === "top" ? (
        <g>
          <rect
            x={x(goal.distance - half)}
            y={y(goal.height)}
            width={goal.opening * scale}
            height={floor - y(goal.height)}
            className="fill-accent-soft"
          />
          {[-1, 1].map((side) => (
            <line
              key={side}
              x1={x(goal.distance + side * half)}
              x2={x(goal.distance + side * half)}
              y1={y(goal.height)}
              y2={floor}
              className="stroke-foreground"
              strokeWidth={3}
              strokeLinecap="round"
            />
          ))}
        </g>
      ) : (
        <g>
          <rect
            x={x(goal.distance)}
            y={y(goal.height + half)}
            width={(xMax - goal.distance) * scale}
            height={goal.opening * scale}
            className="fill-accent-soft"
          />
          <line
            x1={x(goal.distance)}
            x2={x(goal.distance)}
            y1={floor}
            y2={y(goal.height - half)}
            className="stroke-foreground"
            strokeWidth={3}
            strokeLinecap="round"
          />
          <line
            x1={x(goal.distance)}
            x2={x(goal.distance)}
            y1={y(goal.height + half)}
            y2={y(goal.height + half + rim)}
            className="stroke-foreground"
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Shots */}
      <g clipPath="url(#shot-field)" fill="none" strokeLinecap="round">
        {sample.map((flight, index) => (
          <polyline
            key={index}
            points={line(flight)}
            className={
              flight.outcome === "made" ? "stroke-accent" : "stroke-destructive"
            }
            strokeWidth={1}
            strokeDasharray={flight.outcome === "made" ? undefined : "4 3"}
            opacity={flight.outcome === "made" ? 0.22 : 0.45}
          />
        ))}
        {ideal ? (
          <polyline
            points={line(ideal)}
            className="stroke-accent"
            strokeWidth={2.5}
            strokeLinejoin="round"
          />
        ) : null}
      </g>
      {last ? (
        <circle
          cx={x(last[0])}
          cy={y(last[1])}
          r={ballRadius}
          className="fill-accent stroke-background"
          strokeWidth={2}
        />
      ) : null}

      {/* Shooter */}
      <rect
        x={x(-0.6)}
        y={y(Math.max(wheelY, 0.12))}
        width={0.75 * scale}
        height={floor - y(Math.max(wheelY, 0.12))}
        rx={4}
        className="fill-muted stroke-border"
      />
      <circle
        cx={x(wheelX)}
        cy={y(wheelY)}
        r={wheelRadius}
        className="fill-muted-foreground"
      />
      <circle
        cx={x(wheelX)}
        cy={y(wheelY)}
        r={Math.max(wheelRadius * 0.25, 1.5)}
        className="fill-background"
      />
      <circle
        cx={x(0)}
        cy={y(shooter.height)}
        r={ballRadius}
        className="fill-background stroke-accent"
        strokeWidth={2}
      />

      {/* Floor and the distance along it */}
      <line
        x1={0}
        x2={WIDTH}
        y1={floor}
        y2={floor}
        className="stroke-border"
        strokeWidth={2}
      />
      <g className="stroke-muted-foreground" strokeWidth={1}>
        <line x1={x(0)} x2={x(goal.distance)} y1={floor + 14} y2={floor + 14} />
        <line x1={x(0)} x2={x(0)} y1={floor + 9} y2={floor + 19} />
        <line
          x1={x(goal.distance)}
          x2={x(goal.distance)}
          y1={floor + 9}
          y2={floor + 19}
        />
      </g>
      <text
        x={(x(0) + x(goal.distance)) / 2}
        y={floor + 18}
        textAnchor="middle"
        className="fill-muted-foreground stroke-background text-[11px] [paint-order:stroke]"
        strokeWidth={6}
      >
        {feet} ft
      </text>
    </svg>
  );
}
