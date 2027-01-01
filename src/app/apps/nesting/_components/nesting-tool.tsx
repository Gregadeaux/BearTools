"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { useEffect, useMemo, useState } from "react";
import { Card } from "@/components/card";
import { IssueList } from "@/components/printing/issue-list";
import { formatLength } from "@/lib/printing/units";
import { loadCutList } from "../_actions";
import type { NestJob } from "../_lib/job";
import { growShape } from "../_lib/offset";
import { includeStock, isMixed, MAX_TOTAL, readParts, stocksOf, type PartRow, type Stock } from "../_lib/parts";
import { saveSettings, settingsProblem, useSettings, type Machine } from "../_lib/settings";
import { circleDiameter } from "../_lib/shape";
import { AddFiles } from "./add-files";
import { PartList } from "./part-list";
import { Results } from "./results";
import { SettingsForm, Toggle } from "./settings-form";
import { useNesting } from "./use-nesting";

type Failure = { name: string; text: string };

const ALL = "all";
const SOME = "some";
const message = (error: unknown) => (error instanceof Error ? error.message : "This file can't be read.");

/** Gets the parts behind a BearParts link. Files that can't be used come back as failures. */
async function openCut(cut: string): Promise<{ rows: PartRow[]; failures: Failure[] }> {
  const answer = await loadCutList(cut);
  if (!answer.ok) return { rows: [], failures: [{ name: "BearParts", text: answer.error }] };
  const failures: Failure[] = [];
  const lists = await Promise.all(
    answer.parts.map(async (part) => {
      try {
        const response = await fetch(part.fileUrl);
        if (!response.ok) throw new Error("BearParts didn't send the file. Reload the page to try again.");
        return readParts(`${part.name}.${part.fileType}`, await response.text(), {
          quantity: part.quantity,
          material: part.material,
          thickness: part.thicknessIn === null ? null : part.thicknessIn * 25.4,
          unit: part.units === "unknown" ? undefined : part.units,
          page: part.page,
        });
      } catch (error) {
        const text = error instanceof TypeError ? "The file didn't arrive. Reload the page to try again." : message(error);
        failures.push({ name: part.name, text });
        return [];
      }
    }),
  );
  if (answer.missing) {
    failures.push({
      name: "BearParts",
      text: `${answer.missing} ${answer.missing === 1 ? "part is" : "parts are"} gone, or not a DXF or STEP file.`,
    });
  }
  return { rows: lists.flat(), failures };
}

export function NestingTool({ cut, machine }: { cut: string | null; machine: Machine | null }) {
  const settings = useSettings();
  const { unit } = settings;
  const [rows, setRows] = useState<PartRow[]>([]);
  const [failures, setFailures] = useState<Failure[]>([]);
  const [loading, setLoading] = useState(Boolean(cut));

  useEffect(() => {
    if (!cut) return;
    let current = true;
    if (machine) saveSettings({ machine });
    openCut(cut)
      .catch(() => ({
        rows: [],
        failures: [{ name: "BearParts", text: "The parts can't be loaded right now. Reload the page to try again." }],
      }))
      .then(({ rows: found, failures: failed }) => {
        if (!current) return;
        // One sheet is one material, so start with the first instead of mixing them.
        const ready = isMixed(found) ? includeStock(found, stocksOf(found)[0].key) : found;
        setRows((now) => [...now, ...ready]);
        setFailures((now) => [...now, ...failed]);
        setLoading(false);
      });
    return () => {
      current = false;
    };
  }, [cut, machine]);

  async function addFiles(files: File[]) {
    setFailures([]);
    for (const file of files) {
      try {
        const found = readParts(file.name, await file.text());
        setRows((now) => [...now, ...found]);
      } catch (error) {
        setFailures((now) => [...now, { name: file.name, text: message(error) }]);
      }
    }
  }

  const stocks = useMemo(() => stocksOf(rows), [rows]);
  const active = useMemo(() => rows.filter(({ included }) => included), [rows]);
  const activeStocks = stocksOf(active);
  // The one stock that is on the sheet, if it is exactly that.
  const chosen =
    activeStocks.length === 1 &&
    active.length < rows.length &&
    stocks.find(({ key, count }) => key === activeStocks[0].key && count === activeStocks[0].count);
  const total = active.reduce((sum, { quantity }) => sum + quantity, 0);
  const problem = settingsProblem(settings);
  const tooMany = total > MAX_TOTAL;

  const job = useMemo((): NestJob | null => {
    if (!active.length || problem || tooMany) return null;
    const laser = settings.machine === "laser";
    return {
      parts: active.map(({ id, shape, quantity }) => ({
        id,
        quantity,
        // The laser's line is drawn where it really goes. A CNC's software works that out itself.
        shape: laser ? growShape(shape, settings.kerf / 2) : shape,
      })),
      sheet: { length: settings.length, width: settings.width },
      margin: laser ? settings.laserMargin : settings.cncMargin,
      gap: laser ? settings.laserGap : settings.tool + settings.cncGap,
      turning: settings.turning,
      shareCuts: laser && settings.shareCuts,
      useHoles: settings.useHoles,
    };
  }, [
    active, problem, tooMany,
    settings.machine, settings.length, settings.width, settings.turning, settings.useHoles,
    settings.laserMargin, settings.laserGap, settings.kerf, settings.shareCuts,
    settings.cncMargin, settings.tool, settings.cncGap,
  ]);
  const { answer, stale, busy, failed, more } = useNesting(job);

  const names = useMemo(() => new Map(rows.map(({ id, name }, i) => [id, { number: i + 1, name }])), [rows]);
  const problems = useMemo(() => {
    const found = new Map<string, string>();
    for (const row of rows) {
      const small = row.shape.holes.filter((hole) => {
        const diameter = circleDiameter(hole);
        return diameter !== null && diameter < settings.tool - 0.01;
      }).length;
      if (settings.machine === "cnc" && small) {
        found.set(row.id, `${small} ${small === 1 ? "hole is" : "holes are"} smaller than the tool.`);
      }
    }
    for (const id of stale ? [] : answer?.result.tooBig ?? []) found.set(id, "Doesn't fit on this sheet.");
    return found;
  }, [rows, settings.machine, settings.tool, answer, stale]);

  const stockName = ({ material, thickness }: Stock) =>
    [material, thickness === null ? null : formatLength(thickness, unit)].filter(Boolean).join(", ") ||
    "No material or thickness";
  const items = [
    { value: ALL, label: "All parts" },
    ...stocks.map((one) => ({ value: one.key, label: `${stockName(one)} (${one.count})` })),
    ...(chosen || active.length === rows.length ? [] : [{ value: SOME, label: "The parts you checked" }]),
  ];
  const fileName = [settings.machine, ...(activeStocks.length === 1 ? [stockName(activeStocks[0])] : [])].join("_").replace(/[^\w.-]+/g, "-");

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <div className="flex min-w-0 flex-col gap-6">
        <Card className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-semibold tracking-tight">Parts</h2>
            {rows.length > 1 ? (
              <Button
                onClick={() => {
                  setRows([]);
                  setFailures([]);
                }}
              >
                Remove all
              </Button>
            ) : null}
          </div>
          {loading ? <p role="status">Getting the parts from BearParts…</p> : null}
          <IssueList issues={failures.map(({ name, text }) => ({ level: "error", text: `${name}: ${text}` }))} />
          {rows.length ? <PartList rows={rows} unit={unit} problems={problems} onChange={setRows} /> : null}
          <AddFiles onFiles={addFiles} onReject={setFailures} />
          {!rows.length && !loading ? (
            <p className="text-sm text-muted-foreground">
              Or build a <a href="https://bearparts.fly.dev/board#cut-list">cut list in BearParts</a> and open it here.
            </p>
          ) : null}
        </Card>
        <Card className="flex flex-col gap-5">
          <h2 className="text-xl font-semibold tracking-tight">Machine and sheet</h2>
          <SettingsForm settings={settings} />
        </Card>
      </div>

      <Card className="flex flex-col gap-5 lg:sticky lg:top-5">
        <h2 className="text-xl font-semibold tracking-tight">Nest</h2>
        {stocks.length > 1 ? (
          <Field>
            <FieldLabel>Parts to nest</FieldLabel>
            <Select
              items={items}
              value={chosen ? chosen.key : active.length === rows.length ? ALL : SOME}
              onValueChange={(next) => {
                if (typeof next === "string" && next !== SOME) setRows(includeStock(rows, next === ALL ? null : next));
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {items.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        ) : null}
        {isMixed(active) ? (
          <IssueList
            issues={[{
              level: "warning",
              text: "These parts need different materials or thicknesses. Nest each on its own sheet.",
            }]}
          />
        ) : null}
        {failed ? (
          <IssueList issues={[{ level: "error", text: "The nesting stopped unexpectedly. Change a setting to try again." }]} />
        ) : problem ? (
          <p role="alert">{problem}</p>
        ) : tooMany ? (
          <p role="alert">
            That is {total} parts. Nest up to {MAX_TOTAL} at a time.
          </p>
        ) : !rows.length ? (
          <p className="text-sm text-muted-foreground">Add parts to see how they fit on the sheet.</p>
        ) : !active.length ? (
          <p className="text-sm text-muted-foreground">Check the parts you want on the sheet.</p>
        ) : answer ? (
          <>
            <Results
              nest={answer}
              stale={stale}
              busy={busy}
              onMore={more}
              unit={unit}
              names={names}
              drawSheet={settings.drawSheet}
              fileName={fileName}
            />
            <Toggle
              label="Draw the sheet"
              hint="Adds the edge of the sheet to the DXF, on its own layer."
              checked={settings.drawSheet}
              onChange={(drawSheet) => saveSettings({ drawSheet })}
            />
          </>
        ) : (
          <p role="status">Arranging…</p>
        )}
      </Card>
    </div>
  );
}
