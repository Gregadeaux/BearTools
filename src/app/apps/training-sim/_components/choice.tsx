"use client";

import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { SegmentedControl, SegmentedControlIndicator, SegmentedControlItem } from "@ui-sdk/react/segmented-control";

/** One of a few options that are all in view. */
export function Choice<T extends string>({ label, hint, value, options, onChange }: {
  label: string;
  hint?: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <SegmentedControl value={value} onValueChange={(next) => next && onChange(next as T)}>
        <SegmentedControlIndicator />
        {options.map((option) => (
          <SegmentedControlItem key={option.value} value={option.value}>{option.label}</SegmentedControlItem>
        ))}
      </SegmentedControl>
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  );
}
