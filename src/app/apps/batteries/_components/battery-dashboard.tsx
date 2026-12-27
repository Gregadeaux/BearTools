"use client";

import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { Card } from "@/components/card";
import { deleteReading } from "../_actions";
import {
  batteryLabel,
  formatDayAndTime,
  formatDayWithYear,
  formatValue,
  METRICS,
  type Metric,
} from "../_lib/format";
import { RESISTANCE_LIMIT, type Battery } from "../_lib/types";
import { AddBatteryDialog } from "./add-battery-dialog";
import { FishyControl } from "./fishy-control";
import { LogReadingForm } from "./log-reading-form";
import { TrendChart } from "./trend-chart";

function FishyBadge() {
  return (
    <span className="rounded-full border border-destructive px-2 py-0.5 text-xs font-medium text-destructive">
      Fishy
    </span>
  );
}

function ChartLegend({
  selected,
  anyFishy,
}: {
  selected: Battery | null;
  anyFishy: boolean;
}) {
  const key = "inline-block h-0.5 w-4 rounded-full";
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
      {selected ? (
        <li className="flex items-center gap-1.5">
          <span className={`${key} bg-accent`} />
          {batteryLabel(selected)}
        </li>
      ) : null}
      {anyFishy ? (
        <li className="flex items-center gap-1.5">
          <span className={`${key} bg-destructive`} />
          Marked fishy
        </li>
      ) : null}
      <li className="flex items-center gap-1.5">
        <span className={`${key} bg-muted-foreground`} />
        {selected ? "Other batteries" : "Each battery"}
      </li>
    </ul>
  );
}

export function BatteryDashboard({ batteries }: { batteries: Battery[] }) {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected =
    batteries.find((battery) => battery.id === selectedId) ?? null;
  const toggle = (batteryId: number) =>
    setSelectedId((current) => (current === batteryId ? null : batteryId));

  if (batteries.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-4 py-12 text-center">
        <h2 className="text-xl font-semibold tracking-tight">Add your first battery</h2>
        <p className="max-w-md text-sm text-muted-foreground">
          Give each battery a name, then log Battery Beak readings to track voltage, charge and resistance.
        </p>
        <AddBatteryDialog solid />
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold tracking-tight">Log a reading</h2>
        <LogReadingForm
          batteries={batteries}
          selectedId={selected?.id ?? null}
        />
      </Card>

      <Card className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-semibold tracking-tight">
              {selected ? batteryLabel(selected) : "All batteries"}
            </h2>
            {selected?.fishy ? <FishyBadge /> : null}
          </div>
          {selected ? (
            <Button onClick={() => setSelectedId(null)}>Show all</Button>
          ) : (
            <p className="text-sm text-muted-foreground">
              Click a line or a row to follow one battery.
            </p>
          )}
        </div>
        <ChartLegend
          selected={selected}
          anyFishy={batteries.some((battery) => battery.fishy)}
        />
        <div className="grid gap-6 min-[850px]:grid-cols-2 xl:grid-cols-3">
          {(Object.keys(METRICS) as Metric[]).map((metric) => (
            <figure key={metric} className="flex min-w-0 flex-col gap-2 rounded-2xl border border-border p-3">
              <figcaption className="text-sm font-medium">
                {METRICS[metric].title}
                <span className="font-normal text-muted-foreground">
                  {" "}
                  ({METRICS[metric].unit})
                </span>
              </figcaption>
              <TrendChart
                batteries={batteries}
                metric={metric}
                selectedId={selected?.id ?? null}
                onSelect={toggle}
              />
            </figure>
          ))}
        </div>
      </Card>

      <Card className="flex flex-col gap-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-xl font-semibold tracking-tight">Batteries</h2>
          <AddBatteryDialog />
        </div>
        <div className="relative overflow-x-auto">
          <table className="w-full min-w-[40rem] text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-4 font-normal">Battery</th>
                <th className="py-2 pr-4 text-right font-normal">Resistance</th>
                <th className="py-2 pr-4 text-right font-normal">Voltage</th>
                <th className="py-2 pr-4 text-right font-normal">Charge</th>
                <th className="py-2 pr-4 font-normal">Last tested</th>
                <th className="py-2 font-normal">
                  <span className="sr-only">Fishy</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {batteries.map((battery) => {
                const latest = battery.readings.at(-1);
                const high =
                  latest !== undefined && latest.resistance > RESISTANCE_LIMIT;
                const current = battery.id === selected?.id;
                return (
                  <tr
                    key={battery.id}
                    className={`border-b border-border last:border-0 ${current ? "bg-accent-soft" : ""}`}
                  >
                    <td className="py-2 pr-4 pl-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          aria-pressed={current}
                          onClick={() => toggle(battery.id)}
                          className="h-auto border-0 bg-transparent p-0 font-medium underline-offset-4 hover:underline"
                        >
                          {battery.name}
                        </Button>
                        <span className="text-muted-foreground">
                          {battery.year}
                        </span>
                        {battery.fishy ? <FishyBadge /> : null}
                      </div>
                      {battery.fishy && battery.fishyNote ? (
                        <p className="text-xs text-muted-foreground">
                          {battery.fishyNote}
                        </p>
                      ) : null}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {latest ? (
                        <>
                          {formatValue("resistance", latest.resistance)}
                          {high ? (
                            <span className="block text-xs text-destructive">
                              Over {RESISTANCE_LIMIT.toFixed(3)}
                            </span>
                          ) : null}
                        </>
                      ) : (
                        "–"
                      )}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {latest ? formatValue("voltage", latest.voltage) : "–"}
                    </td>
                    <td className="py-2 pr-4 text-right tabular-nums">
                      {latest ? formatValue("charge", latest.charge) : "–"}
                    </td>
                    <td
                      className="py-2 pr-4 text-muted-foreground"
                      suppressHydrationWarning
                    >
                      {latest ? formatDayWithYear(latest.measuredAt) : "Never"}
                    </td>
                    <td className="py-2 pr-2 text-right">
                      <FishyControl battery={battery} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {selected ? (
        <Card className="flex flex-col gap-4">
          <h2 className="text-xl font-semibold tracking-tight">
            {batteryLabel(selected)} readings
          </h2>
          {selected.readings.length === 0 ? (
            <p className="text-sm text-muted-foreground">No readings yet.</p>
          ) : (
            <div className="relative overflow-x-auto">
              <table className="w-full min-w-[30rem] text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="py-2 pr-4 font-normal">When</th>
                    <th className="py-2 pr-4 text-right font-normal">
                      Resistance
                    </th>
                    <th className="py-2 pr-4 text-right font-normal">
                      Voltage
                    </th>
                    <th className="py-2 pr-4 text-right font-normal">Charge</th>
                    <th className="py-2 font-normal">
                      <span className="sr-only">Delete</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {[...selected.readings].reverse().map((reading) => (
                    <tr
                      key={reading.id}
                      className="border-b border-border last:border-0"
                    >
                      <td className="py-2 pr-4" suppressHydrationWarning>
                        {formatDayAndTime(reading.measuredAt)}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatValue("resistance", reading.resistance)}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatValue("voltage", reading.voltage)}
                      </td>
                      <td className="py-2 pr-4 text-right tabular-nums">
                        {formatValue("charge", reading.charge)}
                      </td>
                      <td className="py-2 text-right">
                        <AlertDialog>
                          <AlertDialogTrigger>Delete</AlertDialogTrigger>
                          <AlertDialogBackdrop />
                          <AlertDialogContent className="text-left">
                            <AlertDialogTitle>
                              Delete this reading?
                            </AlertDialogTitle>
                            <AlertDialogDescription>
                              It will be removed from {batteryLabel(selected)}
                              &apos;s history for everyone. This cannot be
                              undone.
                            </AlertDialogDescription>
                            <div className="flex justify-end gap-2">
                              <AlertDialogClose>Cancel</AlertDialogClose>
                              <AlertDialogClose
                                value="confirm"
                                data-variant="destructive"
                                action={() => deleteReading(reading.id)}
                              >
                                Delete
                              </AlertDialogClose>
                            </div>
                          </AlertDialogContent>
                        </AlertDialog>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      ) : null}
    </div>
  );
}
