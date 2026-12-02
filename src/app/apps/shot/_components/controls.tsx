"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";

/** A labelled slider that shows its value with a unit. */
export function Dial({
  label,
  hint,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  digits = 0,
  prefix = "",
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit: string;
  digits?: number;
  /** Shown before the number, for example "±". */
  prefix?: string;
}) {
  return (
    <Field>
      <Slider
        value={value}
        onValueChange={(next) => onChange(next as number)}
        min={min}
        max={max}
        step={step}
        largeStep={step * 10}
        format={(shown) => `${prefix}${shown.toFixed(digits)}${unit}`}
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

/** Pick one of a few options. */
export function Choice<T extends string>({
  label,
  hint,
  value,
  onChange,
  options,
}: {
  label: string;
  hint?: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl
        value={value}
        onValueChange={(next) => next && onChange(next as T)}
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

/** One number in a results grid. */
export function Stat({
  label,
  value,
  detail,
  warn = false,
}: {
  label: string;
  value: string;
  detail?: string;
  warn?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={`text-xl font-semibold tracking-tight tabular-nums ${warn ? "text-destructive" : ""}`}
      >
        {value}
      </dd>
      {detail ? (
        <dd className="text-xs text-muted-foreground">{detail}</dd>
      ) : null}
    </div>
  );
}

/** A numbered section heading: "1  The shot". */
export function StepHeading({
  step,
  title,
  blurb,
}: {
  step: number;
  title: string;
  blurb: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
        {step}
      </span>
      <div>
        <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
        <p className="text-sm text-muted-foreground">{blurb}</p>
      </div>
    </div>
  );
}
