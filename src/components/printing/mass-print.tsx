"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useDeferredValue, useMemo, useState } from "react";
import { download } from "@/lib/printing/download";
import type { Format, PlacedPart } from "@/lib/printing/files";
import { nest } from "@/lib/printing/nest";
import { hasError, type PartKind, type Row } from "@/lib/printing/part";
import { findPrinter, PRINTERS } from "@/lib/printing/printers";
import { GAP, type Saved, type Store } from "@/lib/printing/store";
import { BearPartsDialog, type BearPartsActions } from "./bearparts-dialog";
import { BedMap } from "./bed-map";
import { LengthField } from "./length-field";
import { QuantityInput } from "./quantity-input";

const PRINTER_ITEMS = PRINTERS.map((printer) => ({
  value: printer.id,
  label: `${printer.name} (${printer.width} × ${printer.depth} mm)`,
}));

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
const count = (n: number) => `${n} ${n === 1 ? "part" : "parts"}`;

export function MassPrint<T>({
  kind,
  actions,
  saved,
  save,
  editingId,
  onEdit,
  onRemove,
}: {
  kind: PartKind<T>;
  actions: BearPartsActions;
  saved: Saved<T>;
  save: Store<T>["save"];
  editingId: string | null;
  onEdit: (row: Row<T>) => void;
  onRemove: (row: Row<T>) => void;
}) {
  const { unit, rows } = saved;
  const printer = findPrinter(saved.printerId);
  const [gap, setGap] = useState(saved.gap);
  const gapOk = gap >= GAP.min && gap <= GAP.max;
  const [plateIndex, setPlateIndex] = useState(0);

  // Nesting hundreds of parts takes a moment, so typing and clicking go first.
  const job = useMemo(
    () => ({ rows, printer, gap: saved.gap }),
    [rows, printer, saved.gap],
  );
  const settled = useDeferredValue(job);
  const pending = settled !== job;
  const solids = useMemo(
    () =>
      new Map(
        settled.rows.map(({ id, part }) => [
          id,
          hasError(kind.check(part, "mm")) ? null : kind.solid(part),
        ]),
      ),
    [kind, settled],
  );
  const result = useMemo(
    () =>
      nest(
        settled.rows.flatMap(({ id, quantity }) => {
          const solid = solids.get(id);
          return solid ? [{ id, quantity, footprint: solid.footprint, height: solid.height }] : [];
        }),
        settled.printer,
        settled.gap,
      ),
    [settled, solids],
  );

  const shown = Math.min(plateIndex, Math.max(0, result.plates.length - 1));
  const plate = result.plates[shown];
  const rejected = new Map(result.rejected.map((r) => [r.rowId, r.reason]));

  const placements = plate?.placements ?? [];
  const plateName = `Plate ${shown + 1} of ${result.plates.length}`;

  function plateParts(): PlacedPart<T>[] {
    const parts = new Map(settled.rows.map((row) => [row.id, row.part]));
    return placements.flatMap(({ rowId, x, y }) => {
      const part = parts.get(rowId);
      return part ? [{ part, x, y }] : [];
    });
  }

  function exportPlate(format: Format) {
    const name = `${kind.many}_${settled.printer.id}_plate${shown + 1}of${result.plates.length}_${placements.length}pcs`;
    download(kind, plateParts(), name, format);
  }

  /** What is on the plate, for whoever prints it. */
  const note = [
    `${plateName} for the ${settled.printer.name}, already arranged. Import as one object and don't auto-arrange.`,
    ...settled.rows.flatMap((row) => {
      const copies = placements.filter((place) => place.rowId === row.id).length;
      return copies ? [`${copies} × ${kind.describe(row.part, unit)}`] : [];
    }),
  ].join("\n");

  return (
    <div className="flex flex-col gap-5">
      {rows.length === 0 ? (
        <p className="rounded-ui bg-accent-soft px-4 py-3 text-sm">
          Nothing to print yet. Set up a {kind.one}, choose how many, and press{" "}
          <strong>Add to mass print</strong>.
        </p>
      ) : (
        <ol className="flex flex-col divide-y divide-border">
          {rows.map((row, index) => {
            const text = kind.describe(row.part, unit);
            const problem =
              kind.check(row.part, unit).find((issue) => issue.level === "error")?.text ??
              rejected.get(row.id);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0">
                <span className="inline-flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">
                  {index + 1}
                </span>
                <div className="min-w-48 flex-1 text-sm">
                  <p>
                    {text}
                    {row.id === editingId ? (
                      <span className="text-muted-foreground"> (editing)</span>
                    ) : null}
                  </p>
                  {problem ? (
                    <p className="text-destructive">{problem} Left off the plates.</p>
                  ) : null}
                </div>
                <div className="flex items-center gap-2">
                  <QuantityInput
                    label={text}
                    value={row.quantity}
                    onChange={(quantity) =>
                      save({
                        rows: rows.map((other) =>
                          other.id === row.id ? { ...other, quantity } : other,
                        ),
                      })
                    }
                  />
                  <Button onClick={() => onEdit(row)} aria-label={`Edit ${text}`}>
                    Edit
                  </Button>
                  <Button onClick={() => onRemove(row)} aria-label={`Remove ${text}`}>
                    Remove
                  </Button>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      <div className="grid items-start gap-4 min-[460px]:grid-cols-2">
        <Field>
          <FieldLabel>Printer</FieldLabel>
          <Select
            items={PRINTER_ITEMS}
            value={printer.id}
            onValueChange={(next) => {
              if (typeof next === "string") save({ printerId: next });
            }}
          >
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRINTER_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {printer.note ? <FieldDescription>{printer.note}</FieldDescription> : null}
        </Field>
        <div className="flex flex-col gap-1">
          <LengthField
            label="Space between parts"
            value={gap}
            unit="mm"
            onChange={(next) => {
              setGap(next);
              if (next >= GAP.min && next <= GAP.max) save({ gap: next });
            }}
          />
          {!gapOk && Number.isFinite(gap) ? (
            <p role="alert" className="text-sm text-destructive">
              Use {GAP.min} to {GAP.max} mm. Still using {saved.gap} mm.
            </p>
          ) : null}
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-3">
          <p aria-live="polite" className="text-sm">
            {pending
              ? "Arranging…"
              : plate
                ? `${plateName}: ${count(plate.placements.length)}`
                : "Empty plate"}
          </p>
          {result.plates.length > 1 ? (
            <div className="flex gap-2">
              <Button disabled={shown === 0} onClick={() => setPlateIndex(shown - 1)}>
                Previous plate
              </Button>
              <Button
                disabled={shown === result.plates.length - 1}
                onClick={() => setPlateIndex(shown + 1)}
              >
                Next plate
              </Button>
            </div>
          ) : null}
        </div>
        <div className={pending ? "opacity-60" : undefined}>
          <BedMap printer={settled.printer} plate={plate} solids={solids} />
        </div>
        <p className="text-center text-xs text-muted-foreground">Front of the printer</p>
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            data-variant="solid"
            disabled={!plate || pending}
            onClick={() => exportPlate("stl")}
          >
            Download {result.plates.length > 1 ? `plate ${shown + 1} ` : ""}STL
          </Button>
          <Button disabled={!plate || pending} onClick={() => exportPlate("step")}>
            Download {result.plates.length > 1 ? `plate ${shown + 1} ` : ""}STEP
          </Button>
          <BearPartsDialog
            kind={kind}
            actions={actions}
            disabled={!plate || pending}
            getParts={plateParts}
            defaultName={`${capital(kind.many)} for ${settled.printer.name}, ${plateName.toLowerCase()} (${count(placements.length)})`}
            defaultQuantity={1}
            quantityHint="How many times to print this whole plate."
            note={note}
          />
        </div>
        <p className="text-sm text-muted-foreground">
          {result.plates.length > 1 ? "Each plate is its own file. " : ""}
          Import it as one object and don&apos;t auto-arrange: every part is already in place.
        </p>
      </div>
    </div>
  );
}
