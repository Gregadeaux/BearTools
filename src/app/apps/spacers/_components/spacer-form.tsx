import { BoreFields, ClearanceField } from "@/components/printing/bore-fields";
import { Choice } from "@/components/printing/choice";
import { LengthField } from "@/components/printing/length-field";
import type { Unit } from "@/lib/printing/units";
import type { Spacer } from "../_lib/spacer";

export function SpacerForm({
  spacer,
  unit,
  onChange,
}: {
  spacer: Spacer;
  unit: Unit;
  onChange: (change: Partial<Spacer>) => void;
}) {
  return (
    <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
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
        label={spacer.outerShape === "hex" ? "Outside, flat to flat" : "Outer diameter"}
        value={spacer.outer}
        unit={unit}
        onChange={(outer) => onChange({ outer })}
      />
      <BoreFields part={spacer} unit={unit} label="Inside shape" onChange={onChange} />
      <LengthField
        key={`length-${unit}`}
        label="Length"
        value={spacer.length}
        unit={unit}
        onChange={(length) => onChange({ length })}
      />
      <ClearanceField part={spacer} onChange={onChange} />
    </div>
  );
}
