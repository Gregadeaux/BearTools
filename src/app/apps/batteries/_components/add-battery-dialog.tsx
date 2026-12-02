"use client";

import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  NumberInput,
  NumberInputControl,
  NumberInputGroup,
} from "@ui-sdk/react/number-input";
import { useState, useTransition, type FormEvent } from "react";
import { addBattery } from "../_actions";
import type { FormState } from "../_lib/types";

const initialState: FormState = { error: null, ok: false };

export function AddBatteryDialog({ solid = false }: { solid?: boolean }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState(initialState);
  const [pending, startTransition] = useTransition();

  // Submitted by hand instead of <form action>, which would clear the fields
  // even when the server says no.
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const formData = new FormData(form);
    startTransition(async () => {
      const next = await addBattery(state, formData);
      setState(next);
      if (next.ok) {
        form.reset();
        setOpen(false);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger data-variant={solid ? "solid" : undefined}>
        Add battery
      </DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>Add a battery</DialogTitle>
        <form onSubmit={submit} className="flex flex-col gap-4">
          <Field name="name">
            <FieldLabel>Name</FieldLabel>
            <Input required maxLength={40} placeholder="Grizzly" />
          </Field>
          <Field name="year">
            <FieldLabel>Year bought</FieldLabel>
            <NumberInput
              defaultValue={new Date().getFullYear()}
              min={2000}
              max={new Date().getFullYear() + 1}
              format={{ useGrouping: false }}
              required
            >
              <NumberInputGroup className="w-full">
                <NumberInputControl
                  className="min-w-0 flex-1"
                  inputMode="numeric"
                />
              </NumberInputGroup>
            </NumberInput>
          </Field>
          <p role="alert" className="text-sm text-destructive empty:hidden">
            {state.error}
          </p>
          <div className="flex justify-end gap-2">
            <DialogClose>Cancel</DialogClose>
            <Button type="submit" data-variant="solid" disabled={pending}>
              Add battery
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
