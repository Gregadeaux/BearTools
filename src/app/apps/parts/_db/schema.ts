import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

/** One row per approved note. No row means the note is a draft. */
export const partsApprovals = sqliteTable("parts_approvals", {
  noteId: text("note_id").primaryKey(),
  /** Identifies the exact wording that was approved, so a changed note is a draft again. */
  fingerprint: text("fingerprint").notNull(),
  /** Their name when they approved it. Claude has no account to look it up with later. */
  reviewer: text("reviewer").notNull(),
  /** Their BearParts account, since people can change their own name. */
  reviewerId: text("reviewer_id"),
  approvedAt: integer("approved_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
