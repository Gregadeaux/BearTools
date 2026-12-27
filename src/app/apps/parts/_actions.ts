"use server";

import { eq } from "drizzle-orm";
import { refresh } from "next/cache";
import { isLead } from "@/lib/auth/access";
import { getMember } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { partsApprovals } from "./_db/schema";
import { fingerprint } from "./_lib/approvals";
import { loadCatalog } from "./_lib/catalog";

// Any member can call these with any data, so each one checks who is asking.
// They answer with a message for the person, or null when it worked.

const NOT_ALLOWED = "Only leads and admins can approve advice. Reload the page to check your account.";

/** `seen` identifies the wording on the reviewer's screen, so nobody approves text they didn't read. */
export async function approveNote(id: string, seen: string): Promise<string | null> {
  const member = await getMember();
  if (!member || !isLead(member)) return NOT_ALLOWED;
  const note = (await loadCatalog()).notes.find((one) => one.id === id);
  if (!note) return "This note is no longer in the library. Reload the page.";
  if (fingerprint(note) !== seen) return "This note has just changed. Reload the page and read it again.";

  const approval = {
    fingerprint: seen,
    reviewer: member.name,
    reviewerId: member.id,
    approvedAt: new Date(),
  };
  const db = await getDb();
  await db
    .insert(partsApprovals)
    .values({ noteId: note.id, ...approval })
    .onConflictDoUpdate({ target: partsApprovals.noteId, set: approval });
  refresh();
  return null;
}

export async function withdrawApproval(id: string): Promise<string | null> {
  const member = await getMember();
  if (!member || !isLead(member)) return NOT_ALLOWED;
  if (typeof id !== "string") return "This note is no longer in the library. Reload the page.";
  const db = await getDb();
  await db.delete(partsApprovals).where(eq(partsApprovals.noteId, id));
  refresh();
  return null;
}
