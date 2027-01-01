"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Fragment, useRef, useState, type ReactNode } from "react";
import { Card } from "@/components/card";
import { download } from "@/lib/printing/download";
import { hasError, type PartKind, type Row } from "@/lib/printing/part";
import type { Store } from "@/lib/printing/store";
import type { Unit } from "@/lib/printing/units";
import { BearPartsDialog, type BearPartsActions } from "./bearparts-dialog";
import { Choice } from "./choice";
import { IssueList } from "./issue-list";
import { MassPrint } from "./mass-print";
import { QuantityInput } from "./quantity-input";

const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

const UNITS: { value: Unit; label: string }[] = [
  { value: "in", label: "Inches" },
  { value: "mm", label: "Millimeters" },
];

/**
 * The whole page of an app that makes printable parts: sizes on the left, and on
 * the right one part or a mass print. The app brings its sizes and its preview.
 */
export function PartMaker<T>({
  kind,
  store,
  actions,
  form,
  preview,
}: {
  kind: PartKind<T>;
  store: Store<T>;
  actions: BearPartsActions;
  form: (part: T, unit: Unit, onChange: (change: Partial<T>) => void) => ReactNode;
  /** Drawn only when the sizes are complete. `bad` means the part can't be made. */
  preview: (part: T, unit: Unit, bad: boolean) => ReactNode;
}) {
  const { save } = store;
  const saved = store.useSaved();
  const { unit, rows } = saved;
  const [part, setPart] = useState(kind.initial);
  const [quantity, setQuantity] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Changes when another spacer is loaded, so half-typed text doesn't stay behind.
  const [formKey, setFormKey] = useState(0);
  const [tab, setTab] = useState("one");
  const heading = useRef<HTMLHeadingElement>(null);

  const issues = kind.check(part, unit);
  const blocked = hasError(issues);
  const drawable = kind.drawable(part);
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);

  function addOrSave() {
    save({
      rows: editingId
        ? rows.map((row) => (row.id === editingId ? { ...row, part, quantity } : row))
        : [...rows, { id: crypto.randomUUID(), part, quantity }],
    });
    setEditingId(null);
    setTab("mass");
  }

  function edit(row: Row<T>) {
    setPart(row.part);
    setQuantity(row.quantity);
    setEditingId(row.id);
    setFormKey((key) => key + 1);
    // On a phone the form is far above the list.
    heading.current?.scrollIntoView({ block: "nearest" });
  }

  function remove(row: Row<T>) {
    save({ rows: rows.filter((other) => other.id !== row.id) });
    if (row.id === editingId) setEditingId(null);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Card className="flex flex-col gap-5 lg:sticky lg:top-5">
        <h2 ref={heading} className="scroll-mt-4 text-xl font-semibold tracking-tight">
          {editingId
            ? `Edit ${kind.one} ${rows.findIndex((row) => row.id === editingId) + 1}`
            : `${capital(kind.one)} size`}
        </h2>
        {kind.inchesOnly ? null : (
          <Choice
            label="Units"
            value={unit}
            options={UNITS}
            onChange={(next) => save({ unit: next })}
          />
        )}
        <Fragment key={formKey}>
          {form(part, unit, (change) => setPart((now) => ({ ...now, ...change })))}
        </Fragment>
        <IssueList issues={issues} />
        <div className="flex flex-wrap items-end gap-3 border-t border-border pt-5">
          <Field className="w-auto">
            <FieldLabel>Quantity</FieldLabel>
            <QuantityInput value={quantity} onChange={setQuantity} />
          </Field>
          <Button
            data-variant={tab === "mass" ? "solid" : undefined}
            disabled={blocked}
            onClick={addOrSave}
          >
            {editingId ? "Save changes" : "Add to mass print"}
          </Button>
          {editingId ? <Button onClick={() => setEditingId(null)}>Cancel</Button> : null}
        </div>
      </Card>

      <Card>
        <Tabs value={tab} onValueChange={(next) => next && setTab(next)}>
          <TabsList aria-label="What to print">
            <TabsTab value="one">This {kind.one}</TabsTab>
            <TabsTab value="mass">Mass print{total ? ` (${total})` : ""}</TabsTab>
          </TabsList>
          <TabsPanel value="one">
            <div className="flex flex-col gap-5 pt-4">
              {drawable ? (
                preview(part, unit, blocked)
              ) : (
                <p className="text-sm text-muted-foreground">
                  Fill in the sizes to see the {kind.one}.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {(["stl", "step"] as const).map((format) => (
                  <Button
                    key={format}
                    data-variant={format === "stl" ? "solid" : undefined}
                    disabled={blocked}
                    onClick={() =>
                      download(kind, [{ part, x: 0, y: 0 }], kind.fileName(part), format)
                    }
                  >
                    Download {format.toUpperCase()}
                  </Button>
                ))}
                <BearPartsDialog
                  disabled={blocked}
                  kind={kind}
                  actions={actions}
                  getParts={() => [{ part, x: 0, y: 0 }]}
                  defaultName={drawable ? `${capital(kind.one)}, ${kind.describe(part, unit)}` : ""}
                  defaultQuantity={quantity}
                  note={`Made with ${kind.maker}. Clearance for printing is already in the sizes.`}
                />
              </div>
            </div>
          </TabsPanel>
          <TabsPanel value="mass">
            <div className="pt-4">
              <MassPrint
                kind={kind}
                actions={actions}
                saved={saved}
                save={save}
                editingId={editingId} onEdit={edit} onRemove={remove} />
            </div>
          </TabsPanel>
        </Tabs>
      </Card>
    </div>
  );
}
