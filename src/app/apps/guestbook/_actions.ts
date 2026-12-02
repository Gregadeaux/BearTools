"use server";

import { refresh } from "next/cache";
import { getDb } from "@/lib/db/client";
import { guestbookEntries } from "./_db/schema";

export type AddEntryState = { error: string | null };

export async function addEntry(
  _previous: AddEntryState,
  formData: FormData,
): Promise<AddEntryState> {
  const name = String(formData.get("name") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  // The browser's checks can be skipped, so the server checks again.
  if (!name || !message) return { error: "Enter a name and a message." };
  if (name.length > 60 || message.length > 280) {
    return { error: "That is too long." };
  }

  const db = await getDb();
  await db.insert(guestbookEntries).values({ name, message });
  refresh();
  return { error: null };
}
