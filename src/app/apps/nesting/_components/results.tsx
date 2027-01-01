import { Button } from "@ui-sdk/react/button";
import { useMemo, useState } from "react";
import { IssueList } from "@/components/printing/issue-list";
import { Stats } from "@/components/printing/stats";
import { formatLength, type Unit } from "@/lib/printing/units";
import { cutsFor } from "../_lib/cuts";
import { writeDxf } from "../_lib/dxf-write";
import { shapeArea } from "../_lib/shape";
import { SheetMap } from "./sheet-map";
import type { Nest } from "./use-nesting";

const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? "" : "s"}`;

function save(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "application/dxf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export function Results({
  nest,
  stale,
  busy,
  onMore,
  unit,
  names,
  drawSheet,
  fileName,
}: {
  nest: Nest;
  /** The settings have changed since this was made. */
  stale: boolean;
  busy: boolean;
  onMore: () => void;
  unit: Unit;
  names: Map<string, { number: number; name: string }>;
  /** Adds the edge of the sheet to the files. */
  drawSheet: boolean;
  /** What the files are called, like laser_3.175mm. */
  fileName: string;
}) {
  const [index, setIndex] = useState(0);
  const { job, result, tried } = nest;
  const { sheets } = result;
  const shapes = useMemo(() => new Map(job.parts.map(({ id, shape }) => [id, shape])), [job]);
  const cuts = useMemo(
    () => sheets.map((sheet) => cutsFor(sheet.placements, shapes, job.shareCuts)),
    [sheets, shapes, job],
  );
  if (!sheets.length) {
    return <p className="text-sm">{busy ? "Arranging…" : "None of these parts fit on this sheet."}</p>;
  }

  const shown = Math.min(index, sheets.length - 1);
  const placed = sheets.reduce((sum, sheet) => sum + sheet.placements.length, 0);
  const wanted = job.parts.reduce((sum, part) => sum + part.quantity, 0);
  const last = sheets[sheets.length - 1];
  const usedLength = (sheets.length - 1) * job.sheet.length + last.used;
  const partsArea = sheets.reduce(
    (sum, sheet) =>
      sum + sheet.placements.reduce((area, { partId }) => area + shapeArea(shapes.get(partId)!), 0),
    0,
  );
  const cutLength = cuts.reduce((sum, { length }) => sum + length, 0);
  const many = sheets.length > 1;
  const blocked = stale;

  const download = (at: number) =>
    save(
      writeDxf(cuts[at], unit, drawSheet ? job.sheet : null),
      `nest_${fileName}_sheet${at + 1}of${sheets.length}.dxf`,
    );

  return (
    <div className="flex flex-col gap-5">
      <div className={`flex flex-col gap-5 ${stale ? "opacity-60" : ""}`}>
        <Stats
          items={[
            {
              label: many ? `${sheets.length} sheets, and on the last one` : "Sheet length used",
              value: `${formatLength(last.used, unit)}`,
              detail: `of ${formatLength(job.sheet.length, unit)}, so ${formatLength(Math.max(0, job.sheet.length - last.used), unit)} is left`,
            },
            {
              label: "Material that ends up in parts",
              value: `${Math.round((100 * partsArea) / (usedLength * job.sheet.width))}%`,
              detail: "of the length used",
            },
            {
              label: "Parts placed",
              value: placed === wanted ? String(placed) : `${placed} of ${wanted}`,
              bad: placed < wanted,
            },
            {
              label: "Total length of cuts",
              value: unit === "in" ? `${(cutLength / 25.4).toFixed(0)} in` : `${(cutLength / 1000).toFixed(2)} m`,
              detail: result.shared > 0 ? `${formatLength(Math.round(result.shared * 10) / 10, unit)} saved by sharing` : undefined,
            },
          ]}
        />
        {result.tooBig.length ? (
          <IssueList
            issues={[{
              level: "error",
              text: `${plural(result.tooBig.length, "part")} won't fit on this sheet: ${result.tooBig.map((id) => names.get(id)?.name).join(", ")}.`,
            }]}
          />
        ) : null}
        {many ? (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p aria-live="polite" className="text-sm font-medium">
              Sheet {shown + 1} of {sheets.length}: {plural(sheets[shown].placements.length, "part")}
            </p>
            <div className="flex gap-2">
              <Button disabled={shown === 0} onClick={() => setIndex(shown - 1)}>
                Previous sheet
              </Button>
              <Button disabled={shown === sheets.length - 1} onClick={() => setIndex(shown + 1)}>
                Next sheet
              </Button>
            </div>
          </div>
        ) : null}
        <SheetMap
          // Another sheet, or another size of it, starts unzoomed.
          key={`${shown} ${job.sheet.length} ${job.sheet.width}`}
          job={job}
          sheet={sheets[shown]}
          cuts={cuts[shown]}
          names={names}
          unit={unit}
        />
        {cuts[shown].shared.length ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true" className="h-1 w-6 shrink-0 rounded-full bg-primary" />
            Shared edge, cut once for two parts
          </p>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p role="status" className="text-sm text-muted-foreground">
          {busy
            ? "Looking for a better fit…"
            : nest.finished
              ? "This is as tight as it gets."
              : `Best of ${tried.toLocaleString("en-US")} arrangements.`}
        </p>
        {busy || nest.finished ? null : <Button onClick={onMore}>Keep looking for 30 seconds</Button>}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button data-variant="solid" disabled={blocked} onClick={() => download(shown)}>
          Download {many ? `sheet ${shown + 1} ` : ""}DXF
        </Button>
        {many ? (
          <Button disabled={blocked} onClick={() => sheets.forEach((_, at) => download(at))}>
            Download all {sheets.length} sheets
          </Button>
        ) : null}
      </div>
    </div>
  );
}
