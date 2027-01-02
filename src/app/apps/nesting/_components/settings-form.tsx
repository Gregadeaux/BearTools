import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Choice } from "@/components/printing/choice";
import { LengthField } from "@/components/printing/length-field";
import type { Unit } from "@/lib/printing/units";
import type { Turning } from "../_lib/job";
import { saveSettings, type Machine, type Settings } from "../_lib/settings";

const MACHINES: { value: Machine; label: string }[] = [
  { value: "laser", label: "Laser" },
  { value: "cnc", label: "CNC" },
];
const UNITS: { value: Unit; label: string }[] = [
  { value: "in", label: "Inches" },
  { value: "mm", label: "mm" },
];
const TURNING: { value: Turning; label: string }[] = [
  { value: "any", label: "Any angle" },
  { value: "quarter", label: "90°" },
  { value: "half", label: "180°" },
];

export function Toggle({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Field className="flex flex-row items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <FieldLabel>{label}</FieldLabel>
        {hint ? <FieldDescription>{hint}</FieldDescription> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} className="shrink-0">
        <SwitchThumb />
      </Switch>
    </Field>
  );
}

export function SettingsForm({ settings }: { settings: Settings }) {
  const { unit, machine } = settings;
  const size = (key: "length" | "width" | "laserMargin" | "laserGap" | "kerf" | "cncMargin" | "tool" | "cncGap", label: string, hint?: string) => (
    <LengthField
      key={`${key}-${unit}`}
      label={label}
      hint={hint}
      unit={unit}
      value={settings[key]}
      onChange={(value) => saveSettings({ [key]: value })}
    />
  );
  return (
    <div className="flex flex-col gap-5">
      <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
        <Choice label="Machine" value={machine} options={MACHINES} onChange={(next) => saveSettings({ machine: next })} />
        <Choice label="Units" value={unit} options={UNITS} onChange={(next) => saveSettings({ unit: next })} />
        {size("length", "Sheet length")}
        {size("width", "Sheet width")}
        {machine === "laser" ? (
          <>
            <div className="min-[460px]:col-span-2">
              <Toggle
                label="Share cuts"
                hint="Straight edges touch, with no space between them, and are cut once."
                checked={settings.shareCuts}
                onChange={(shareCuts) => saveSettings({ shareCuts })}
              />
            </div>
            {settings.shareCuts
              ? size("laserGap", "Space if not shared", "Around curves, and edges that don't line up.")
              : size("laserGap", "Space between parts")}
            {size("laserMargin", "Space at the edges")}
            {size("kerf", "Width of the cut", "Parts come out exact if you enter it. Use 0 if your laser software already corrects for it.")}
          </>
        ) : (
          <>
            {size("tool", "Tool diameter")}
            {size("cncGap", "Extra space", "Added to the tool diameter between parts.")}
            {size("cncMargin", "Space at the edges", "Leave room for the tool and for clamps.")}
          </>
        )}
        <Choice
          label="Turn parts"
          hint={settings.turning === "half" ? "Keeps the grain in one direction." : undefined}
          value={settings.turning}
          options={TURNING}
          onChange={(turning) => saveSettings({ turning })}
        />
      </div>
      <Toggle
        label="Use the holes"
        hint="Puts small parts inside the holes of large ones."
        checked={settings.useHoles}
        onChange={(useHoles) => saveSettings({ useHoles })}
      />
    </div>
  );
}
