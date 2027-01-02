import { CHASSIS } from "../_lib/drive-config";
import { FIELD, OBSTACLES, ZONE_DEPTH } from "../_lib/field";
import type { Vec } from "../_lib/math";
import type { Scenario } from "../_lib/scenarios";
import type { Trace } from "../_lib/sim";

const { length: L, width: W } = FIELD;
const line = (points: Vec[]) => points.map(({ x, y }) => `${x.toFixed(2)},${y.toFixed(2)}`).join(" ");

/** The run from above, with your wall on the left. You are the thick line. */
export function RunMap({ trace, scenario, className = "" }: { trace: Trace; scenario: Scenario; className?: string }) {
  const far = Math.max(8, ...[trace.player, ...trace.defenders].flat().map(({ x }) => x + 0.8));
  const wide = Math.min(L, far);
  const end = trace.player.at(-1);
  return (
    <svg
      viewBox={`-0.1 ${-W - 0.1} ${wide + 0.2} ${W + 0.2}`}
      role="img" aria-label="The path you drove, seen from above" className={className}
    >
      <g transform="scale(1,-1)" fill="none" strokeLinejoin="round" strokeLinecap="round">
        <rect width={L} height={W} className="fill-muted stroke-border" strokeWidth={0.06} />
        <rect width={ZONE_DEPTH} height={W} className="fill-accent-soft" />
        {OBSTACLES.map(({ x0, x1, y0, y1 }, i) => (
          <rect key={i} x={x0} y={y0} width={x1 - x0} height={y1 - y0} className="fill-border" />
        ))}
        {scenario.cones.map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={0.14} className="fill-muted-foreground" />)}
        {trace.defenders.map((path, i) => (
          <polyline key={i} points={line(path)} className="stroke-destructive" strokeWidth={0.05} opacity={0.7} />
        ))}
        <polyline points={line(trace.player)} className="stroke-accent" strokeWidth={0.11} />
        {end ? <circle cx={end.x} cy={end.y} r={CHASSIS.half / 2} className="fill-accent" /> : null}
      </g>
    </svg>
  );
}
