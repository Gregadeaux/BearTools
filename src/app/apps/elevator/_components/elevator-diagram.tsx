import {
  bottoms,
  type ElevatorInput,
  type ElevatorResult,
} from "../_lib/model";

const WIDTH = 340;
const HEIGHT = 540;
const FLOOR_Y = HEIGHT - 28;
const TOP_Y = 24;
const CENTER_X = 178;
const OUTER_WIDTH = 150;
const TUBE = 9;
const STEP = TUBE + 3;
const MOVE =
  "transition-transform duration-300 ease-out motion-reduce:transition-none";

function inches(value: number) {
  return `${Number(value.toFixed(1))} in`;
}

/** A front view of the elevator, posed with the reach point at the goal (or as close as it gets). */
export function ElevatorDiagram({
  input,
  result,
}: {
  input: ElevatorInput;
  result: ElevatorResult;
}) {
  const top = Math.max(
    input.goal,
    result.highestReach,
    result.stowedHeight,
    36,
  );
  const domain = Math.ceil((top * 1.08) / 12) * 12;
  const scale = (FLOOR_Y - TOP_Y) / domain;
  const y = (height: number) => FLOOR_Y - height * scale;

  const edges = bottoms(input.baseHeight, result.jointTravel);
  const frameBottoms = edges.slice(0, -1);
  const carriageBottom = edges[edges.length - 1];
  const frameHeight = input.frameLength * scale;
  const innerWidth = OUTER_WIDTH - frameBottoms.length * STEP * 2;

  const reachY = y(result.poseReach);
  const goalY = y(input.goal);
  const missed = !result.reaches;
  const ticks = Array.from(
    { length: domain / 12 + 1 },
    (_, index) => index * 12,
  );

  // The joint with the least overlap is the one worth pointing at.
  let tightest: { from: number; to: number } | null = null;
  for (let frame = 1; frame < frameBottoms.length; frame++) {
    const from = frameBottoms[frame];
    const to = frameBottoms[frame - 1] + input.frameLength;
    if (!tightest || to - from < tightest.to - tightest.from) {
      tightest = { from, to };
    }
  }

  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      role="img"
      aria-label={
        result.reaches
          ? `Elevator extended so the reach point is at ${inches(input.goal)}.`
          : `Elevator at its limit, ${inches(Math.abs(result.margin))} away from the goal of ${inches(input.goal)}.`
      }
      className="h-full max-h-[27rem] w-full select-none"
    >
      {ticks.map((tick) => (
        <g key={tick}>
          <line
            x1={44}
            x2={WIDTH - 8}
            y1={y(tick)}
            y2={y(tick)}
            className={tick === 0 ? "stroke-foreground" : "stroke-border"}
            strokeWidth={tick === 0 ? 1.5 : 1}
          />
          <text
            x={38}
            y={y(tick) + 3.5}
            textAnchor="end"
            className="fill-muted-foreground text-[10px] tabular-nums"
          >
            {tick}
          </text>
        </g>
      ))}

      {frameBottoms.map((bottom, frame) => {
        const width = OUTER_WIDTH - frame * STEP * 2;
        const left = CENTER_X - width / 2;
        const below =
          frame > 0 ? frameBottoms[frame - 1] + input.frameLength : 0;
        const overlap = frame > 0 ? Math.max(below - bottom, 0) * scale : 0;
        return (
          <g
            key={frame}
            className={MOVE}
            style={{ transform: `translateY(${y(bottom) - frameHeight}px)` }}
          >
            <rect
              x={left}
              y={0}
              width={width}
              height={frameHeight}
              rx={2}
              fill="none"
              className="stroke-muted-foreground"
              strokeWidth={1}
            />
            {[left, left + width - TUBE].map((x) => (
              <g key={x}>
                <rect
                  x={x}
                  y={0}
                  width={TUBE}
                  height={frameHeight}
                  rx={2}
                  className="fill-muted stroke-muted-foreground"
                  strokeWidth={1}
                />
                {overlap > 0 ? (
                  <rect
                    x={x}
                    y={frameHeight - overlap}
                    width={TUBE}
                    height={overlap}
                    rx={2}
                    className="fill-accent"
                  />
                ) : null}
              </g>
            ))}
          </g>
        );
      })}

      <g
        className={MOVE}
        style={{ transform: `translateY(${y(carriageBottom)}px)` }}
      >
        <rect
          x={CENTER_X - innerWidth / 2 + TUBE + 3}
          y={-input.carriageHeight * scale}
          width={innerWidth - (TUBE + 3) * 2}
          height={input.carriageHeight * scale}
          rx={3}
          className="fill-accent-soft stroke-accent"
          strokeWidth={1.5}
        />
        <line
          x1={CENTER_X}
          x2={CENTER_X}
          y1={-Math.min(input.reachOffset, input.carriageHeight) * scale}
          y2={-input.reachOffset * scale}
          className="stroke-accent"
          strokeWidth={1.5}
        />
        <circle
          cx={CENTER_X}
          cy={-input.reachOffset * scale}
          r={4.5}
          className="fill-accent stroke-background"
          strokeWidth={2}
        />
      </g>

      {missed ? (
        <line
          x1={CENTER_X}
          x2={CENTER_X}
          y1={reachY}
          y2={goalY}
          className="stroke-destructive"
          strokeWidth={1.5}
          strokeDasharray="2 3"
        />
      ) : null}

      <line
        x1={44}
        x2={WIDTH - 8}
        y1={goalY}
        y2={goalY}
        className={missed ? "stroke-destructive" : "stroke-accent"}
        strokeWidth={1.5}
        strokeDasharray="6 4"
      />
      <text
        x={WIDTH - 8}
        y={goalY - 6}
        textAnchor="end"
        className={`text-[11px] font-medium ${missed ? "fill-destructive" : "fill-accent"}`}
      >
        Goal {inches(input.goal)}
      </text>

      {tightest && tightest.to > tightest.from ? (
        <g>
          <line
            x1={CENTER_X + OUTER_WIDTH / 2 + 10}
            x2={CENTER_X + OUTER_WIDTH / 2 + 10}
            y1={y(tightest.to)}
            y2={y(tightest.from)}
            className="stroke-accent"
            strokeWidth={1.5}
          />
          {[tightest.to, tightest.from].map((edge) => (
            <line
              key={edge}
              x1={CENTER_X + OUTER_WIDTH / 2 + 6}
              x2={CENTER_X + OUTER_WIDTH / 2 + 14}
              y1={y(edge)}
              y2={y(edge)}
              className="stroke-accent"
              strokeWidth={1.5}
            />
          ))}
          <text
            x={CENTER_X + OUTER_WIDTH / 2 + 18}
            y={y((tightest.to + tightest.from) / 2) + 3.5}
            className="fill-foreground text-[10px] tabular-nums"
          >
            {inches(tightest.to - tightest.from)}
          </text>
        </g>
      ) : null}
    </svg>
  );
}
