import "server-only";

import { asc } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { batteriesBatteries, batteriesReadings } from "../_db/schema";
import type { Battery } from "./types";

/** Every battery with its readings, oldest reading first. */
export async function loadBatteries(): Promise<Battery[]> {
  const db = await getDb();
  const [batteries, readings] = await Promise.all([
    db
      .select()
      .from(batteriesBatteries)
      .orderBy(asc(batteriesBatteries.name), asc(batteriesBatteries.year)),
    db
      .select()
      .from(batteriesReadings)
      .orderBy(asc(batteriesReadings.measuredAt), asc(batteriesReadings.id)),
  ]);

  const byId = new Map<number, Battery>(
    batteries.map((battery) => [
      battery.id,
      {
        id: battery.id,
        name: battery.name,
        year: battery.year,
        fishy: battery.fishy,
        fishyNote: battery.fishyNote,
        fishyAt: battery.fishyAt?.getTime() ?? null,
        readings: [],
      },
    ]),
  );

  for (const reading of readings) {
    byId.get(reading.batteryId)?.readings.push({
      id: reading.id,
      batteryId: reading.batteryId,
      resistance: reading.resistance,
      voltage: reading.voltage,
      charge: reading.charge,
      measuredAt: reading.measuredAt.getTime(),
    });
  }

  return [...byId.values()];
}
