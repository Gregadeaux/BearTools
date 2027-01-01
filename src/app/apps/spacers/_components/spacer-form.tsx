"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { STAR_POINTS, type Spacer } from "../_lib/spacer";
import type { Unit } from "../_lib/units";
import { LengthField } from "./length-field";

export function Choice<T extends string>({
  label,
  hint,
  value,
  options,
  onChange,
}: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl
        value={value}
        onValueChange={(next) => {
          const option = options.find((candidate) => candidate.value === next);
          if (option) onChange(option.value);
        }}
      >
        <SegmentedControlIndicator />
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>
            {option.label}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  );
}

export function SpacerForm({
  spacer,
  unit,
  onChange,
}: {
  spacer: Spacer;
  unit: Unit;
  onChange: (change: Partial<Spacer>) => void;
}) {
  const hex = spacer.outerShape === "hex";
  const star = spacer.boreShape === "star";
  return (
    <>
      <div className="grid gap-4 min-[460px]:grid-cols-2">
        <Choice
          label="Outside shape"
          value={spacer.outerShape}
          options={[
            { value: "circle", label: "Circle" },
            { value: "hex", label: "Hex" },
          ]}
          onChange={(outerShape) => onChange({ outerShape })}
        />
        <LengthField
          key={`outer-${unit}`}
          label={hex ? "Outside, flat to flat" : "Outer diameter"}
          value={spacer.outer}
          unit={unit}
          onChange={(outer) => onChange({ outer })}
        />
        <Choice
          label="Inside shape"
          value={spacer.boreShape}
          options={[
            { value: "circle", label: "Circle" },
            { value: "star", label: "Universal hex" },
          ]}
          onChange={(boreShape) => onChange({ boreShape })}
        />
        <LengthField
          key={`bore-${unit}`}
          label={star ? "Hex shaft, flat to flat" : "Inner diameter"}
          value={spacer.bore}
          unit={unit}
          onChange={(bore) => onChange({ bore })}
        />
      </div>
      {star ? (
        <Choice
          label="Star points"
          hint="A hex shaft slides in at any point. More points means less turning to line it up, but shallower grooves."
          value={String(spacer.points)}
          options={STAR_POINTS.map((points) => ({
            value: String(points),
            label: String(points),
          }))}
          onChange={(next) =>
            onChange({
              points: STAR_POINTS.find((points) => String(points) === next) ?? spacer.points,
            })
          }
        />
      ) : null}
      <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
        <LengthField
          key={`length-${unit}`}
          label="Length"
          value={spacer.length}
          unit={unit}
          onChange={(length) => onChange({ length })}
        />
        <LengthField
          label="Hole clearance"
          hint="Added to the hole, because prints shrink inward."
          value={spacer.clearance}
          unit="mm"
          onChange={(clearance) => onChange({ clearance })}
        />
      </div>
    </>
  );
}
