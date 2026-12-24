"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { getDb } from "@/lib/db/client";
import { partsApprovals } from "./_db/schema";
import { fingerprint } from "./_lib/approvals";
import { loadCatalog } from "./_lib/catalog";
import { currentReviewer, endSession, startSession } from "./_lib/reviewer";

// Anyone can call these with any data, so each one checks who is asking.
// They answer with a message for the person, or null when it worked.

const SIGNED_OUT = "You are signed out. Reload the page and sign in again.";

export async function signIn(key: string): Promise<string | null> {
  if (typeof key !== "string" || !(await startSession(key.trim()))) {
    return "That review key is not right.";
  }
  refresh();
  return null;
}

export async function signOut() {
  await endSession();
  refresh();
}

/** `seen` identifies the wording on the mentor's screen, so nobody approves text they didn't read. */
export async function approveNote(id: string, seen: string): Promise<string | null> {
  const reviewer = await currentReviewer();
  if (!reviewer) return SIGNED_OUT;
  const note = (await loadCatalog()).notes.find((one) => one.id === id);
  if (!note) return "This note is no longer in the library. Reload the page.";
  if (fingerprint(note) !== seen) return "This note has just changed. Reload the page and read it again.";

  const approval = { fingerprint: seen, reviewer, approvedAt: new Date() };
  const db = await getDb();
  await db
    .insert(partsApprovals)
    .values({ noteId: note.id, ...approval })
    .onConflictDoUpdate({ target: partsApprovals.noteId, set: approval });
  refresh();
  return null;
}

export async function withdrawApproval(id: string): Promise<string | null> {
  if (!(await currentReviewer())) return SIGNED_OUT;
  if (typeof id !== "string") return "This note is no longer in the library. Reload the page.";
  const db = await getDb();
  await db.delete(partsApprovals).where(eq(partsApprovals.noteId, id));
  refresh();
  return null;
}
