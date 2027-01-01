import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { ClearanceField } from "@/components/printing/bore-fields";
import { Choice } from "@/components/printing/choice";
import { LengthField } from "@/components/printing/length-field";
import { QuantityInput } from "@/components/printing/quantity-input";
import type { Unit } from "@/lib/printing/units";
import { BELT_WIDTHS, BOLTS, HEX_SHAFTS, TEETH, type Pulley } from "../_lib/pulley";

export function PulleyForm({
  pulley,
  unit,
  onChange,
}: {
  pulley: Pulley;
  unit: Unit;
  onChange: (change: Partial<Pulley>) => void;
}) {
  return (
    <>
      <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
        <Field>
          <FieldLabel>Teeth</FieldLabel>
          <QuantityInput
            value={pulley.teeth}
            min={TEETH.min}
            max={TEETH.max}
            onChange={(teeth) => onChange({ teeth })}
          />
        </Field>
        <Choice
          label="Belt width (mm)"
          value={pulley.beltWidth}
          options={BELT_WIDTHS.map((width) => ({ value: width, label: String(width) }))}
          onChange={(beltWidth) => onChange({ beltWidth })}
        />
      </div>
      <Choice
        label="Flanges"
        value={pulley.flanges}
        options={[
          { value: "both", label: "Both sides" },
          { value: "bottom", label: "Bottom only" },
          { value: "none", label: "None" },
        ]}
        onChange={(flanges) => onChange({ flanges })}
      />
      <Choice
        label="Hole"
        value={pulley.boreShape === "circle" ? "circle" : pulley.bore}
        options={[
          ...HEX_SHAFTS.map(({ size, label }) => ({ value: size, label })),
          { value: "circle", label: "Circle" },
        ]}
        onChange={(hole) =>
          onChange(
            typeof hole === "number" ? { boreShape: "hex", bore: hole } : { boreShape: "circle" },
          )
        }
      />
      <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
        {pulley.boreShape === "circle" ? (
          <LengthField
            key={`bore-${unit}`}
            label="Hole diameter"
            value={pulley.bore}
            unit={unit}
            onChange={(bore) => onChange({ bore })}
          />
        ) : null}
        <ClearanceField
          part={pulley}
          hint="Added to every hole, because prints shrink inward."
          onChange={onChange}
        />
      </div>
      <Field className="flex flex-row flex-wrap items-center gap-x-2">
        <Checkbox checked={pulley.boss} onCheckedChange={(next) => onChange({ boss: next === true })}>
          <CheckboxIndicator />
        </Checkbox>
        <FieldLabel>Bearing boss</FieldLabel>
        <FieldDescription className="w-full">
          A raised ring on one side that touches only the inner race of a 1.125 in hex bearing.
        </FieldDescription>
      </Field>
      {pulley.boss ? (
        <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
          <LengthField
            key={`boss-${unit}`}
            label="Boss diameter"
            value={pulley.bossDiameter}
            unit={unit}
            onChange={(bossDiameter) => onChange({ bossDiameter })}
          />
          <LengthField
            key={`boss-length-${unit}`}
            label="Boss length"
            value={pulley.bossLength}
            unit={unit}
            onChange={(bossLength) => onChange({ bossLength })}
          />
        </div>
      ) : null}
      <Field className="flex flex-row flex-wrap items-center gap-x-2">
        <Checkbox
          checked={pulley.bolts}
          onCheckedChange={(next) => onChange({ bolts: next === true })}
        >
          <CheckboxIndicator />
        </Checkbox>
        <FieldLabel>Bolt circle</FieldLabel>
      </Field>
      {pulley.bolts ? (
        <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
          <LengthField
            key={`bolt-circle-${unit}`}
            label="Circle diameter"
            value={pulley.boltCircle}
            unit={unit}
            onChange={(boltCircle) => onChange({ boltCircle })}
          />
          <LengthField
            key={`bolt-hole-${unit}`}
            label="Bolt hole diameter"
            value={pulley.boltHole}
            unit={unit}
            onChange={(boltHole) => onChange({ boltHole })}
          />
          <Field>
            <FieldLabel>Number of holes</FieldLabel>
            <QuantityInput
              value={pulley.boltCount}
              min={BOLTS.min}
              max={BOLTS.max}
              onChange={(boltCount) => onChange({ boltCount })}
            />
          </Field>
        </div>
      ) : null}
    </>
  );
}
