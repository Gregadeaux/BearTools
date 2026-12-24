import "server-only";

import { createHash } from "node:crypto";
import { getDb } from "@/lib/db/client";
import { partsApprovals } from "../_db/schema";
import type { Note } from "./types";

export type Approval = { reviewer: string; approvedAt: Date; current: boolean };

/** Changes when anything a mentor judged changes: the advice, what it covers or its source. */
export function fingerprint({ level, key, text, sourceType, sourceUrl }: Note): string {
  return createHash("sha256")
    .update(JSON.stringify([level, key, text, sourceType, sourceUrl ?? null]))
    .digest("hex");
}

/** The approval of each note that has one. It isn't current if the note changed since. */
export async function loadApprovals(notes: Note[]): Promise<Map<string, Approval>> {
  const db = await getDb();
  const rows = new Map((await db.select().from(partsApprovals)).map((row) => [row.noteId, row]));
  return new Map(
    notes.flatMap((note) => {
      const row = rows.get(note.id);
      if (!row) return [];
      const { reviewer, approvedAt } = row;
      return [[note.id, { reviewer, approvedAt, current: row.fingerprint === fingerprint(note) }]];
    }),
  );
}
