import { holesPath, profilePath } from "@/components/printing/top-view";
import { isCircle, reach, type Point } from "@/lib/printing/solid";
import { formatLength, type Unit } from "@/lib/printing/units";
import { outsideDiameter, pulleys, toothProfile, type Pulley } from "../_lib/pulley";

const SIZE = 240;

const polygon = (points: Point[]) =>
  `M${points.map(({ x, y }) => `${x.toFixed(3)} ${y.toFixed(3)}`).join("L")}Z`;

/** The pulley from the top, boss and tooth count facing you, and from the side. */
export function PulleyPreview({ pulley, unit }: { pulley: Pulley; unit: Unit }) {
  const solid = pulleys.solid(pulley);
  const { rings, engraving, footprint, height } = solid;
  const widest = footprint.r;
  const scale = (SIZE / 2 - 8) / widest;
  const line = 1 / scale;
  const flanged = pulley.flanges !== "none";
  const teeth = profilePath(toothProfile(pulley));
  const holes = holesPath(solid);

  // Half of the side view, from the bottom up. Teeth reach out to the outside diameter.
  const edge = rings.slice(1, -1).map(({ profile, z }) => ({ x: reach(profile), y: z }));
  const side = [...edge, ...edge.map(({ x, y }) => ({ x: -x, y })).reverse()];
  const fit = Math.min(90 / (2 * widest), (SIZE - 40) / height);
  const toothed = rings.slice(1, -1).filter(({ profile }) => !isCircle(profile));
  const outer = outsideDiameter(pulley) / 2;
  const gaps = Array.from({ length: pulley.teeth }, (_, i) => (i * 2 * Math.PI) / pulley.teeth)
    .filter((angle) => Math.sin(angle) > 0.05)
    .map((angle) => outer * Math.cos(angle));

  return (
    <div className="grid grid-cols-[minmax(0,5fr)_minmax(0,2fr)] items-end gap-4">
      <figure className="flex flex-col items-center gap-2">
        <svg
          viewBox={`${-SIZE / 2} ${-SIZE / 2} ${SIZE} ${SIZE}`}
          role="img"
          aria-label={`Top view, ${pulley.teeth} teeth, ${formatLength(2 * widest, unit)} across.`}
          className="w-full max-w-72"
        >
          {/* y points up in the model and down in SVG. */}
          <g transform={`scale(${scale} ${-scale})`} strokeWidth={1.5 * line} strokeLinejoin="round">
            <path
              d={(flanged ? profilePath({ radius: widest }) : teeth) + holes}
              fillRule="evenodd"
              className="fill-accent-soft stroke-accent"
            />
            {flanged ? (
              <path
                d={teeth}
                className="fill-none stroke-accent"
                strokeWidth={line}
                strokeDasharray={pulley.flanges === "both" ? `${3 * line} ${2 * line}` : undefined}
              />
            ) : null}
            {pulley.boss ? (
              <path
                d={profilePath({ radius: pulley.bossDiameter / 2 })}
                className="fill-none stroke-accent"
              />
            ) : null}
            {engraving ? (
              <path
                d={engraving.shapes
                  .flatMap(({ outline, islands }) => [outline, ...islands])
                  .map(polygon)
                  .join("")}
                fillRule="evenodd"
                className="fill-accent"
              />
            ) : null}
          </g>
        </svg>
        <figcaption className="text-xs text-muted-foreground">
          Top{pulley.flanges === "both" ? ". The dashed line is the teeth under the flange." : ""}
        </figcaption>
      </figure>
      <figure className="flex flex-col items-center gap-2">
        <svg
          viewBox={`-50 ${-SIZE + 10} 100 ${SIZE}`}
          role="img"
          aria-label={`Side view, ${formatLength(height, unit)} tall.`}
          className="w-full max-w-32"
        >
          <g transform={`scale(${fit} ${-fit})`} strokeLinejoin="round">
            <path d={polygon(side)} className="fill-accent-soft stroke-accent" strokeWidth={1.5 / fit} />
            {toothed.length === 2
              ? gaps.map((x) => (
                  <line
                    key={x}
                    x1={x}
                    x2={x}
                    y1={toothed[0].z}
                    y2={toothed[1].z}
                    className="stroke-accent"
                    strokeWidth={0.75 / fit}
                  />
                ))
              : null}
          </g>
          <line x1={-50} x2={50} y1={1} y2={1} className="stroke-border" strokeWidth={2} />
        </svg>
        <figcaption className="text-xs text-muted-foreground">Side, as printed</figcaption>
      </figure>
    </div>
  );
}
