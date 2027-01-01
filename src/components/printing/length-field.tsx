"use client";

import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { lengthText, parseLength, type Unit } from "@/lib/printing/units";

/**
 * A text box for a length that also takes fractions and units. Reports
 * millimetres, or NaN while the text isn't a length. Give it a `key` with the
 * unit in it, so switching units rewrites the text.
 */
export function LengthField({
  label,
  hint,
  value,
  unit,
  onChange,
}: {
  label: string;
  hint?: string;
  value: number;
  unit: Unit;
  onChange: (mm: number) => void;
}) {
  // What was typed, kept only until it is a finished, valid length.
  const [typed, setTyped] = useState<string | null>(null);
  const text = typed ?? (Number.isFinite(value) ? lengthText(value, unit) : "");
  const bad = parseLength(text, unit) === null;

  return (
    <Field invalid={bad ? true : undefined}>
      <FieldLabel>
        {label} <span className="font-normal text-muted-foreground">({unit})</span>
      </FieldLabel>
      <Input
        value={text}
        autoComplete="off"
        onValueChange={(next) => {
          setTyped(next);
          onChange(parseLength(next, unit) ?? NaN);
        }}
        onBlur={() => {
          if (!bad) setTyped(null);
        }}
      />
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
      {bad ? (
        <FieldError match>
          Type a number or a fraction, like {unit === "in" ? "0.5 or 1/2" : "12.7"}.
        </FieldError>
      ) : null}
    </Field>
  );
}
