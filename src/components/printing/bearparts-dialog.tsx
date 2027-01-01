"use client";

import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useState, useTransition, type FormEvent } from "react";
import type { Sent, Subsystem } from "@/lib/printing/bearparts";
import { placeSolids, type Format, type PlacedPart } from "@/lib/printing/files";
import type { PartKind } from "@/lib/printing/part";
import type { Answer } from "@/lib/printing/send";
import { Choice } from "./choice";
import { QuantityInput } from "./quantity-input";
import { drawThumbnail } from "./thumbnail";

/** The folder BearParts uses when no subsystem is chosen. */
const NO_SUBSYSTEM = { value: "none", label: "None (Onshape imports folder)" };

/** Each size once, and where its copies go. */
function pack<T>(parts: PlacedPart<T>[]) {
  const sizes: T[] = [];
  const places = parts.map(({ part, x, y }) => {
    if (!sizes.includes(part)) sizes.push(part);
    return [sizes.indexOf(part), x, y];
  });
  return JSON.stringify({ sizes, places });
}

/** The app's own server actions, which check that the person is signed in. */
export type BearPartsActions = {
  getSubsystems: () => Promise<Answer<Subsystem[]>>;
  send: (form: FormData) => Promise<Answer<Sent>>;
};

type Props<T> = {
  kind: PartKind<T>;
  actions: BearPartsActions;
  /** Called when sending, so a big plate isn't built on every change. */
  getParts: () => PlacedPart<T>[];
  defaultName: string;
  defaultQuantity: number;
  note: string;
  /** Explains what one of the quantity is. */
  quantityHint?: string;
};

function SendForm<T>({
  kind,
  actions,
  getParts,
  defaultName,
  defaultQuantity,
  note,
  quantityHint,
  subsystems,
  listError,
  onSent,
}: Props<T> & {
  subsystems: Subsystem[] | null;
  listError: string | null;
  onSent: (sent: Sent) => void;
}) {
  const [name, setName] = useState(defaultName);
  const [format, setFormat] = useState<Format>("stl");
  const [subsystemId, setSubsystemId] = useState(NO_SUBSYSTEM.value);
  const [queue, setQueue] = useState(false);
  const [quantity, setQuantity] = useState(defaultQuantity);
  const [material, setMaterial] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const items = [
    NO_SUBSYSTEM,
    ...(subsystems ?? []).map(({ id, label }) => ({ value: id, label })),
  ];

  function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    startTransition(async () => {
      const parts = getParts();
      const form = new FormData();
      form.set("parts", pack(parts));
      form.set("name", name);
      form.set("format", format);
      form.set("note", note);
      form.set("material", material);
      form.set("quantity", String(quantity));
      if (queue) form.set("queue", "1");
      const folderId = subsystems?.find((one) => one.id === subsystemId)?.folderId;
      if (folderId) form.set("folderId", folderId);
      const thumb = await drawThumbnail(placeSolids(kind, parts)).catch(() => null);
      if (thumb) form.set("thumb", thumb, "thumb.png");
      try {
        const result = await actions.send(form);
        if (result.ok) onSent(result.value);
        else setError(result.error);
      } catch {
        setError("Something went wrong. Check BearParts' library before sending again.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <Field>
        <FieldLabel>Part name</FieldLabel>
        <Input value={name} onValueChange={setName} required maxLength={120} autoComplete="off" />
      </Field>
      <Choice
        label="File type"
        value={format}
        options={[
          { value: "stl", label: "STL" },
          { value: "step", label: "STEP" },
        ]}
        onChange={setFormat}
      />
      <Field>
        <FieldLabel>Subsystem</FieldLabel>
        <Select
          items={items}
          value={subsystemId}
          disabled={!subsystems}
          onValueChange={(next) => {
            if (typeof next === "string") setSubsystemId(next);
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {listError ? (
          <FieldDescription>{listError}</FieldDescription>
        ) : !subsystems ? (
          <FieldDescription>Loading subsystems…</FieldDescription>
        ) : null}
      </Field>
      <Field className="flex flex-row items-center gap-2">
        <Checkbox checked={queue} onCheckedChange={(next) => setQueue(next === true)}>
          <CheckboxIndicator />
        </Checkbox>
        <FieldLabel>Add to the 3D printing queue</FieldLabel>
      </Field>
      {queue ? (
        <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
          <Field>
            <FieldLabel>Quantity</FieldLabel>
            <QuantityInput value={quantity} onChange={setQuantity} />
            {quantityHint ? <FieldDescription>{quantityHint}</FieldDescription> : null}
          </Field>
          <Field>
            <FieldLabel>Material</FieldLabel>
            <Input value={material} onValueChange={setMaterial} placeholder="PETG" maxLength={60} />
          </Field>
        </div>
      ) : null}
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error}
      </p>
      <div className="flex justify-end gap-2">
        <DialogClose>Cancel</DialogClose>
        <Button type="submit" data-variant="solid" disabled={pending || !name.trim()}>
          {pending ? "Sending…" : "Send to BearParts"}
        </Button>
      </div>
    </form>
  );
}

/** Sends the file to the BearParts library, like its Onshape panel does. */
export function BearPartsDialog<T>({ disabled, ...props }: Props<T> & { disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const [sent, setSent] = useState<Sent | null>(null);
  const [subsystems, setSubsystems] = useState<Subsystem[] | null>(null);
  const [listError, setListError] = useState<string | null>(null);
  const [, startTransition] = useTransition();

  function change(next: boolean) {
    setOpen(next);
    if (!next) return;
    setSent(null);
    setListError(null);
    if (subsystems) return;
    startTransition(async () => {
      try {
        const result = await props.actions.getSubsystems();
        if (result.ok) setSubsystems(result.value);
        else setListError(result.error);
      } catch {
        setListError("The subsystems can't be listed right now.");
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger disabled={disabled}>Add to BearParts</DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{sent ? "Sent to BearParts" : "Add to BearParts"}</DialogTitle>
        {sent ? (
          <div className="flex flex-col gap-4">
            <p role="status">
              It&apos;s in the library{sent.queued ? " and on the 3D printing queue" : ""}.{" "}
              <a href={sent.url} target="_blank" rel="noreferrer">
                Open it in BearParts
              </a>
            </p>
            <div className="flex justify-end">
              <DialogClose>Done</DialogClose>
            </div>
          </div>
        ) : open ? (
          <SendForm {...props} subsystems={subsystems} listError={listError} onSent={setSent} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
