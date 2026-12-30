"use client";

import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Textarea } from "@ui-sdk/react/textarea";
import { leftWord, overWord } from "../_lib/words";

/**
 * A question with a text for an answer. You can type past the limit, so nothing gets cut off without a word,
 * and it says how much is too much. A form with such a field can't be sent.
 */
export function TextField({
  label, value, onChange, most, rows, hint = "", problem = "", required, placeholder, inputMode,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  most: number;
  /** More than one line to type in. */
  rows?: number;
  hint?: string;
  problem?: string;
  required?: boolean;
  placeholder?: string;
  inputMode?: "url" | "numeric";
}) {
  const trouble = overWord(value, most) || problem;
  const words = [hint, leftWord(value, most)].filter(Boolean).join(". ");
  const box = { value, onValueChange: onChange, required, placeholder };
  return (
    <Field invalid={trouble ? true : undefined}>
      <FieldLabel>{label}</FieldLabel>
      {rows ? <Textarea rows={rows} {...box} /> : <Input autoComplete="off" inputMode={inputMode} {...box} />}
      {trouble ? <FieldError match>{trouble}</FieldError> : words && <FieldDescription>{words}</FieldDescription>}
    </Field>
  );
}

/** The same for a field without a label of its own. */
export function Room({ text, most }: { text: string; most: number }) {
  const over = overWord(text, most);
  return (
    <p className={over ? "sw-alert" : "sw-room"} role="status">
      {over || leftWord(text, most)}
    </p>
  );
}
