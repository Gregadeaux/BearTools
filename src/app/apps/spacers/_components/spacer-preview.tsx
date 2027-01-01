import { topView } from "@/components/printing/top-view";
import { reach } from "@/lib/printing/solid";
import { formatLength, type Unit } from "@/lib/printing/units";
import { spacers, thinnestWall, type Spacer } from "../_lib/spacer";

const SIZE = 240;

/** The spacer from the top, with its thinnest wall marked, and from the side. */
export function SpacerPreview({ spacer, unit, bad }: { spacer: Spacer; unit: Unit; bad: boolean }) {
  const solid = spacers.solid(spacer);
  const radius = Math.max(...solid.rings.map((ring) => reach(ring.profile)));
  const scale = (SIZE / 2 - 8) / radius;
  const wall = thinnestWall(spacer);
  const line = 1 / scale;

  const sideWidth = spacer.outer;
  const fit = Math.min(90 / sideWidth, (SIZE - 40) / spacer.length);
  const w = sideWidth * fit;
  const h = Math.max(1, spacer.length * fit);

  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,2fr)] items-end gap-4">
      <figure className="flex flex-col items-center gap-2">
        <svg
          viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`Top view. Thinnest wall: ${formatLength(wall.thickness, unit)}.`}
          className="w-full max-w-72"
        >
          {/* y points up in the model and down in SVG. */}
          <g transform={`scale(${scale} ${-scale})`}>
            <path
              d={topView(solid).body}
              fillRule="evenodd"
              className="fill-accent-soft stroke-accent"
              strokeWidth={1.5 * line}
              strokeLinejoin="round"
            />
            <line
              x1={wall.from.x}
              y1={wall.from.y}
              x2={wall.to.x}
              y2={wall.to.y}
              className={bad ? "stroke-destructive" : "stroke-foreground"}
              strokeWidth={4 * line}
            />
          </g>
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Top. The dark line is the thinnest wall.
        </figcaption>
      </figure>
      <figure className="flex flex-col items-center gap-2">
        <svg
          viewBox={`-50 ${-SIZE + 10} 100 ${SIZE}`}
          role="img"
          aria-label={`Side view, ${formatLength(spacer.length, unit)} long.`}
          className="w-full max-w-32"
        >
          <rect
            x={-w / 2}
            y={-h}
            width={w}
            height={h}
            className="fill-accent-soft stroke-accent"
            strokeWidth={1.5}
          />
          <line x1={-50} x2={50} y1={1} y2={1} className="stroke-border" strokeWidth={2} />
        </svg>
        <figcaption className="text-xs text-muted-foreground">Side</figcaption>
      </figure>
    </div>
  );
}
