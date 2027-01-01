import { STAR_POINTS, type Bore } from "@/lib/printing/shapes";
import type { Unit } from "@/lib/printing/units";
import { Choice } from "./choice";
import { LengthField } from "./length-field";

/** The hole's shape and size. Put it in a two-column grid. */
export function BoreFields({
  part,
  unit,
  label,
  onChange,
}: {
  part: Bore;
  unit: Unit;
  label: string;
  onChange: (change: Partial<Bore>) => void;
}) {
  const star = part.boreShape === "star";
  return (
    <>
      <Choice
        label={label}
        value={part.boreShape}
        options={[
          { value: "circle", label: "Circle" },
          { value: "star", label: "Universal hex" },
        ]}
        onChange={(boreShape) => onChange({ boreShape })}
      />
      <LengthField
        key={`bore-${unit}`}
        label={star ? "Hex shaft, flat to flat" : "Inner diameter"}
        value={part.bore}
        unit={unit}
        onChange={(bore) => onChange({ bore })}
      />
      {star ? (
        <div className="min-[460px]:col-span-2">
          <Choice
            label="Star points"
            hint="A hex shaft slides in at any point. More points means less turning to line it up, but shallower grooves."
            value={part.points}
            options={STAR_POINTS.map((points) => ({ value: points, label: String(points) }))}
            onChange={(points) => onChange({ points })}
          />
        </div>
      ) : null}
    </>
  );
}

export function ClearanceField({
  part,
  hint = "Added to the hole, because prints shrink inward.",
  onChange,
}: {
  part: Bore;
  hint?: string;
  onChange: (change: Partial<Bore>) => void;
}) {
  return (
    <LengthField
      label="Hole clearance"
      hint={hint}
      value={part.clearance}
      unit="mm"
      onChange={(clearance) => onChange({ clearance })}
    />
  );
}
