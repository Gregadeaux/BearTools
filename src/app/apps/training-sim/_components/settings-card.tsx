"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack, SliderValue } from "@ui-sdk/react/slider";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Card } from "@/components/card";
import { saveSettings, type Settings } from "../_lib/settings";
import { Choice } from "./choice";

function Dial({ label, hint, value, range, show, onChange }: {
  label: string;
  hint?: string;
  value: number;
  range: { min: number; max: number; step: number };
  show: (value: number) => string;
  onChange: (value: number) => void;
}) {
  return (
    <Field>
      <Slider
        value={value}
        onValueChange={(next) => onChange(next as number)}
        {...range}
        format={show}
        className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1"
      >
        <FieldLabel>{label}</FieldLabel>
        <SliderValue className="text-sm font-medium text-foreground tabular-nums" />
        <SliderControl className="col-span-2">
          <SliderTrack>
            <SliderIndicator />
            <SliderThumb />
          </SliderTrack>
        </SliderControl>
      </Slider>
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  );
}

function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Field>
      <div className="flex items-center justify-between gap-4">
        <FieldLabel>{label}</FieldLabel>
        <Switch checked={checked} onCheckedChange={(next) => onChange(next)}>
          <SwitchThumb />
        </Switch>
      </div>
      <FieldDescription>{hint}</FieldDescription>
    </Field>
  );
}

const CONTROLS: [string, string, string][] = [
  ["Drive", "Left stick", "W A S D"],
  ["Turn", "Right stick", "← → or J L"],
  ["Lock the wheels in an X", "X", "Space"],
  ["Drive slower", "Less stick", "Shift"],
  ["Start, or try again", "A", "Enter"],
  ["Restart", "Back", "R"],
  ["Pause", "Start", "P or Esc"],
];

export function SettingsCard({ settings, steady }: { settings: Settings; steady: boolean }) {
  const { station, zoom, swap } = settings;
  return (
    <Card>
      <Tabs defaultValue="controls" className="flex flex-col gap-5">
        <TabsList aria-label="Settings">
          <TabsTab value="controls">Controls</TabsTab>
          <TabsTab value="view">View</TabsTab>
        </TabsList>

        <TabsPanel value="controls" className="flex flex-col gap-4">
          <table className="w-full text-left text-sm">
            <thead className="text-muted-foreground">
              <tr className="border-b border-border">
                <th className="py-1.5 pr-3 font-normal"><span className="sr-only">What it does</span></th>
                <th className="py-1.5 pr-3 font-normal">Gamepad</th>
                <th className="py-1.5 font-normal">Keyboard</th>
              </tr>
            </thead>
            <tbody>
              {CONTROLS.map(([what, pad, keys]) => (
                <tr key={what} className="border-b border-border last:border-0">
                  <th scope="row" className="py-1.5 pr-3 font-normal">{what}</th>
                  <td className="py-1.5 pr-3 font-medium">{pad}</td>
                  <td className="py-1.5 font-medium">{keys}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="text-sm text-muted-foreground">
            Forward is always away from you, whichever way the robot faces. Press a button on a gamepad to wake it up. On a touch
            screen, each half of the picture is a stick.
          </p>
          <Toggle
            label="Swap the sticks" hint="Turn with the left one and drive with the right one."
            checked={swap} onChange={(next) => saveSettings({ swap: next })}
          />
        </TabsPanel>

        <TabsPanel value="view" className="flex flex-col gap-5">
          <Choice
            label="Driver station" hint="The tower stands between 2 and 3." value={station}
            options={[{ value: "1", label: "1, left" }, { value: "2", label: "2, middle" }, { value: "3", label: "3, right" }]}
            onChange={(next) => saveSettings({ station: next })}
          />
          <Dial
            label="Zoom on a robot far away" value={zoom} range={{ min: 0, max: 1, step: 0.1 }} show={(value) => `${Math.round(value * 100)}%`}
            hint="A screen shows less than your eyes do, so some zoom feels closer to the real thing."
            onChange={(next) => saveSettings({ zoom: next })}
          />
          <Toggle
            label="Steady head" hint="Leans slower and keeps the horizon level. Try it when the view makes you dizzy."
            checked={steady} onChange={(next) => saveSettings({ steady: next })}
          />
        </TabsPanel>
      </Tabs>
    </Card>
  );
}
