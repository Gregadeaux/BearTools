"use server";

import { and, eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { requireMember } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { batteriesBatteries, batteriesReadings } from "./_db/schema";
import { LIMITS, type FormState } from "./_lib/types";

// Any member can call these with any data, so each one checks who is asking and checks its input again.

const fail = (error: string): FormState => ({ error, ok: false });
const done: FormState = { error: null, ok: true };

function wholeNumber(value: unknown) {
  const number = Number(value);
  return Number.isInteger(number) ? number : null;
}

export async function addBattery(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireMember();
  const name = String(formData.get("name") ?? "").trim();
  const year = wholeNumber(formData.get("year"));
  const nextYear = new Date().getFullYear() + 1;

  if (!name || name.length > 40)
    return fail("Enter a name up to 40 characters.");
  if (year === null || year < 2000 || year > nextYear) {
    return fail(`Enter a year between 2000 and ${nextYear}.`);
  }

  const db = await getDb();
  const existing = await db
    .select({ id: batteriesBatteries.id })
    .from(batteriesBatteries)
    .where(
      and(eq(batteriesBatteries.name, name), eq(batteriesBatteries.year, year)),
    );
  if (existing.length > 0)
    return fail(`There is already a ${year} battery named ${name}.`);

  await db.insert(batteriesBatteries).values({ name, year });
  refresh();
  return done;
}

export async function logReading(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireMember();
  const batteryId = wholeNumber(formData.get("batteryId"));
  const resistance = Number(formData.get("resistance"));
  const voltage = Number(formData.get("voltage"));
  // Number("") is 0, which would pass as a flat battery.
  const chargeText = String(formData.get("charge") ?? "").trim();
  const charge = chargeText === "" ? NaN : Number(chargeText);

  if (batteryId === null) return fail("Choose a battery.");
  if (!(
    resistance >= LIMITS.resistance.min && resistance <= LIMITS.resistance.max
  )) {
    return fail(
      `Enter the resistance in ohms, between ${LIMITS.resistance.min} and ${LIMITS.resistance.max}.`,
    );
  }
  if (!(voltage >= LIMITS.voltage.min && voltage <= LIMITS.voltage.max)) {
    return fail(
      `Enter the voltage, between ${LIMITS.voltage.min} and ${LIMITS.voltage.max}.`,
    );
  }

  if (!(charge >= LIMITS.charge.min && charge <= LIMITS.charge.max)) {
    return fail(
      `Enter the charge in percent, between ${LIMITS.charge.min} and ${LIMITS.charge.max}.`,
    );
  }

  const db = await getDb();
  const battery = await db
    .select({ id: batteriesBatteries.id })
    .from(batteriesBatteries)
    .where(eq(batteriesBatteries.id, batteryId));
  if (battery.length === 0) return fail("That battery no longer exists.");

  await db
    .insert(batteriesReadings)
    .values({ batteryId, resistance, voltage, charge });
  refresh();
  return done;
}

export async function setFishy(
  batteryId: number,
  fishy: boolean,
  note: string,
): Promise<void> {
  await requireMember();
  if (!Number.isInteger(batteryId)) return;
  const trimmed = String(note).trim().slice(0, 200);

  const db = await getDb();
  await db
    .update(batteriesBatteries)
    .set({
      fishy,
      fishyNote: fishy && trimmed ? trimmed : null,
      fishyAt: fishy ? new Date() : null,
    })
    .where(eq(batteriesBatteries.id, batteryId));
  refresh();
}

export async function deleteReading(readingId: number): Promise<void> {
  await requireMember();
  if (!Number.isInteger(readingId)) return;
  const db = await getDb();
  await db.delete(batteriesReadings).where(eq(batteriesReadings.id, readingId));
  refresh();
}
