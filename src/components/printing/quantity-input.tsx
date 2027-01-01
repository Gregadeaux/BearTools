"use client";

import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { MAX_QUANTITY } from "@/lib/printing/part";

/** A whole number with buttons for one less and one more. */
export function QuantityInput({
  value,
  onChange,
  label,
  min = 1,
  max = MAX_QUANTITY,
}: {
  value: number;
  onChange: (value: number) => void;
  /** Names the box when it isn't inside a Field with a label. */
  label?: string;
  min?: number;
  max?: number;
}) {
  return (
    <NumberInput
      value={value}
      min={min}
      max={max}
      onValueChange={(next) => {
        if (next !== null && next >= min && next <= max) onChange(Math.round(next));
      }}
    >
      <NumberInputGroup className="w-32">
        <NumberInputDecrement aria-label={label ? `One less: ${label}` : "One less"} />
        <NumberInputControl
          className="min-w-0 flex-1 text-center"
          inputMode="numeric"
          aria-label={label ? `Quantity: ${label}` : undefined}
        />
        <NumberInputIncrement aria-label={label ? `One more: ${label}` : "One more"} />
      </NumberInputGroup>
    </NumberInput>
  );
}
