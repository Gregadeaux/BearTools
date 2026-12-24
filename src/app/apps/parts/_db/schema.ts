import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One row per approved note. No row means the note is a draft. */
export const partsApprovals = sqliteTable("parts_approvals", {
  noteId: text("note_id").primaryKey(),
  /** Identifies the exact wording that was approved, so a changed note is a draft again. */
  fingerprint: text("fingerprint").notNull(),
  reviewer: text("reviewer").notNull(),
  approvedAt: integer("approved_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
