"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { useRef, useState } from "react";
import { Card } from "@/components/card";
import { download } from "../_lib/download";
import type { Row } from "../_lib/nest";
import {
  checkSpacer,
  DEFAULT_SPACER,
  describeSpacer,
  hasError,
  spacerFileName,
  thinnestWall,
  type Spacer,
} from "../_lib/spacer";
import { save, useSaved } from "../_lib/store";
import { formatLength, type Unit } from "../_lib/units";
import { BearPartsDialog } from "./bearparts-dialog";
import { IssueList } from "./issue-list";
import { MassPrint } from "./mass-print";
import { QuantityInput } from "./quantity-input";
import { Choice, SpacerForm } from "./spacer-form";
import { SpacerPreview } from "./spacer-preview";

const UNITS: { value: Unit; label: string }[] = [
  { value: "in", label: "Inches" },
  { value: "mm", label: "Millimeters" },
];

export function SpacerMaker() {
  const saved = useSaved();
  const { unit, rows } = saved;
  const [spacer, setSpacer] = useState<Spacer>(DEFAULT_SPACER);
  const [quantity, setQuantity] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(null);
  // Changes when another spacer is loaded, so half-typed text doesn't stay behind.
  const [formKey, setFormKey] = useState(0);
  const [tab, setTab] = useState("one");
  const heading = useRef<HTMLHeadingElement>(null);

  const issues = checkSpacer(spacer, unit);
  const blocked = hasError(issues);
  const sizes = [spacer.outer, spacer.bore, spacer.length, spacer.clearance];
  const drawable = sizes.every((size) => Number.isFinite(size) && size >= 0) &&
    spacer.outer > 0 && spacer.bore > 0 && spacer.length > 0;
  const wall = thinnestWall(spacer).thickness;
  const total = rows.reduce((sum, row) => sum + row.quantity, 0);

  function addOrSave() {
    save({
      rows: editingId
        ? rows.map((row) => (row.id === editingId ? { ...row, spacer, quantity } : row))
        : [...rows, { id: crypto.randomUUID(), spacer, quantity }],
    });
    setEditingId(null);
    setTab("mass");
  }

  function edit(row: Row) {
    setSpacer(row.spacer);
    setQuantity(row.quantity);
    setEditingId(row.id);
    setFormKey((key) => key + 1);
    // On a phone the form is far above the list.
    heading.current?.scrollIntoView({ block: "nearest" });
  }

  function remove(row: Row) {
    save({ rows: rows.filter((other) => other.id !== row.id) });
    if (row.id === editingId) setEditingId(null);
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Card className="flex flex-col gap-5 lg:sticky lg:top-5">
        <h2 ref={heading} className="scroll-mt-4 text-xl font-semibold tracking-tight">
          {editingId
            ? `Edit spacer ${rows.findIndex((row) => row.id === editingId) + 1}`
            : "Spacer size"}
        </h2>
        <Choice
          label="Units"
          value={unit}
          options={UNITS}
          onChange={(next) => save({ unit: next })}
        />
        <SpacerForm
          key={formKey}
          spacer={spacer}
          unit={unit}
          onChange={(change) => setSpacer((now) => ({ ...now, ...change }))}
        />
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
            <TabsTab value="one">This spacer</TabsTab>
            <TabsTab value="mass">Mass print{total ? ` (${total})` : ""}</TabsTab>
          </TabsList>
          <TabsPanel value="one">
            <div className="flex flex-col gap-5 pt-4">
              {drawable ? (
                <>
                  <SpacerPreview spacer={spacer} unit={unit} bad={blocked} />
                  <dl className="grid gap-3 rounded-2xl bg-accent-soft p-4 min-[460px]:grid-cols-2">
                    <div>
                      <dt className="text-sm text-muted-foreground">Thinnest wall</dt>
                      <dd
                        className={`text-xl font-semibold tracking-tight tabular-nums ${blocked ? "text-destructive" : ""}`}
                      >
                        {wall > 0 ? formatLength(wall, unit) : "None"}
                      </dd>
                      {wall > 0 && unit === "in" ? (
                        <dd className="text-xs text-muted-foreground">
                          {formatLength(wall, "mm")}
                        </dd>
                      ) : null}
                    </div>
                    <div>
                      <dt className="text-sm text-muted-foreground">Hole as printed</dt>
                      <dd className="text-xl font-semibold tracking-tight tabular-nums">
                        {formatLength(spacer.bore + spacer.clearance, unit)}
                      </dd>
                      <dd className="text-xs text-muted-foreground">
                        {spacer.boreShape === "star" ? "Flat to flat" : "Diameter"}, with
                        clearance
                      </dd>
                    </div>
                  </dl>
                </>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Fill in the sizes to see the spacer.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                {(["stl", "step"] as const).map((format) => (
                  <Button
                    key={format}
                    data-variant={format === "stl" ? "solid" : undefined}
                    disabled={blocked}
                    onClick={() =>
                      download([{ spacer, x: 0, y: 0 }], spacerFileName(spacer), format)
                    }
                  >
                    Download {format.toUpperCase()}
                  </Button>
                ))}
                <BearPartsDialog
                  disabled={blocked}
                  getParts={() => [{ spacer, x: 0, y: 0 }]}
                  defaultName={drawable ? `Spacer, ${describeSpacer(spacer, unit)}` : ""}
                  defaultQuantity={quantity}
                  note={
                    drawable
                      ? `Made with Spacer Maker. ${Number(spacer.clearance.toFixed(2))} mm of clearance is already in the hole.`
                      : ""
                  }
                />
              </div>
            </div>
          </TabsPanel>
          <TabsPanel value="mass">
            <div className="pt-4">
              <MassPrint saved={saved} editingId={editingId} onEdit={edit} onRemove={remove} />
            </div>
          </TabsPanel>
        </Tabs>
      </Card>
    </div>
  );
}
