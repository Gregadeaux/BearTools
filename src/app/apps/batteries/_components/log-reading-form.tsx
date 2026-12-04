"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from "@ui-sdk/react/number-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useState, useTransition, type FormEvent } from "react";
import { logReading } from "../_actions";
import { batteryLabel } from "../_lib/format";
import { LIMITS, type Battery, type FormState } from "../_lib/types";

const initialState: FormState = { error: null, ok: false };

/** One row: pick the battery, type the three numbers off the Battery Beak, log. */
export function LogReadingForm({
  batteries,
  selectedId,
}: {
  batteries: Battery[];
  selectedId: number | null;
}) {
  const [state, setState] = useState(initialState);
  const [pending, startTransition] = useTransition();

  // Submitted by hand instead of <form action>, which would clear the fields
  // even when the server says no.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const next = await logReading(state, formData);
      setState(next);
      if (next.ok) form.reset();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="grid items-end gap-4 sm:grid-cols-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
        <Field name="batteryId" className="sm:col-span-3 lg:col-span-1">
          <FieldLabel>Battery</FieldLabel>
          <Select
            key={selectedId ?? "none"}
            defaultValue={selectedId === null ? undefined : String(selectedId)}
            placeholder="Choose a battery"
            required
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {batteries.map((battery) => (
                <SelectItem key={battery.id} value={String(battery.id)}>
                  {batteryLabel(battery)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field name="resistance">
          <FieldLabel>Resistance (Ω)</FieldLabel>
          <NumberInput
            {...LIMITS.resistance}
            step={0.001}
            format={{ minimumFractionDigits: 3, maximumFractionDigits: 3 }}
            required
          >
            <NumberInputGroup className="w-full">
              <NumberInputControl
                className="min-w-0 flex-1"
                placeholder="0.015"
                inputMode="decimal"
              />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Field name="voltage">
          <FieldLabel>Voltage (V)</FieldLabel>
          <NumberInput
            {...LIMITS.voltage}
            step={0.01}
            format={{ minimumFractionDigits: 2, maximumFractionDigits: 2 }}
            required
          >
            <NumberInputGroup className="w-full">
              <NumberInputControl
                className="min-w-0 flex-1"
                placeholder="12.80"
                inputMode="decimal"
              />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Field name="charge">
          <FieldLabel>Charge (%)</FieldLabel>
          <NumberInput {...LIMITS.charge} step={1} required>
            <NumberInputGroup className="w-full">
              <NumberInputControl
                className="min-w-0 flex-1"
                placeholder="100"
                inputMode="numeric"
              />
            </NumberInputGroup>
          </NumberInput>
        </Field>
        <Button
          type="submit"
          data-variant="solid"
          disabled={pending}
          className="sm:col-span-3 sm:justify-self-end lg:col-span-1"
        >
          Log reading
        </Button>
      </div>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {state.error}
      </p>
    </form>
  );
}
