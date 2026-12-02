"use client";

import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { useState } from "react";
import { setFishy } from "../_actions";
import { batteryLabel } from "../_lib/format";
import type { Battery } from "../_lib/types";

/** "Mark fishy" with an optional note, or "Clear" once a battery is already marked. */
export function FishyControl({ battery }: { battery: Battery }) {
  const [note, setNote] = useState("");

  if (battery.fishy) {
    return (
      <Button onClick={() => setFishy(battery.id, false, "")}>
        Clear fishy
      </Button>
    );
  }

  return (
    <Dialog onOpenChange={(open) => open && setNote("")}>
      <DialogTrigger>Mark fishy</DialogTrigger>
      <DialogBackdrop />
      <DialogContent className="text-left">
        <DialogTitle>Mark {batteryLabel(battery)} as fishy?</DialogTitle>
        <DialogDescription>
          Use this when a battery acted up in a match, even if its numbers look
          fine. It stays marked until someone clears it.
        </DialogDescription>
        <Field>
          <FieldLabel>What happened? (optional)</FieldLabel>
          <Input
            value={note}
            onValueChange={(value) => setNote(value)}
            maxLength={200}
            placeholder="Browned out in qualification 32"
          />
        </Field>
        <div className="flex justify-end gap-2">
          <DialogClose>Cancel</DialogClose>
          <DialogClose
            data-variant="destructive"
            action={() => setFishy(battery.id, true, note)}
          >
            Mark fishy
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
