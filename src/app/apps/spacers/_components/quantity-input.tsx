"use client";

import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { MAX_QUANTITY } from "../_lib/spacer";

export function QuantityInput({
  value,
  onChange,
  label,
}: {
  value: number;
  onChange: (value: number) => void;
  /** Names the box when it isn't inside a Field with a label. */
  label?: string;
}) {
  return (
    <NumberInput
      value={value}
      min={1}
      max={MAX_QUANTITY}
      onValueChange={(next) => {
        if (next !== null && next >= 1 && next <= MAX_QUANTITY) onChange(Math.round(next));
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
