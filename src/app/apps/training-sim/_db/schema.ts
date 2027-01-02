import { sql } from "drizzle-orm";
import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

// Table names must start with "training_sim_".

/** Everyone's best run of each scenario, at each level. */
export const trainingSimRuns = sqliteTable(
  "training_sim_runs",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    /** Who drove it. Never leaves the server; people see the name. */
    memberId: text("member_id").notNull(),
    name: text("name").notNull(),
    /** Ids from _lib/scenarios.ts. */
    scenario: text("scenario").notNull(),
    board: text("board").notNull(),
    /** SCORE_VERSION at the time. Only runs of the current version are shown. */
    version: integer("version").notNull(),
    /** See Score in _lib/scoring.ts. */
    value: integer("value").notNull(),
    time: integer("time").notNull(),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (table) => [
    uniqueIndex("training_sim_runs_best_unique").on(table.version, table.scenario, table.board, table.memberId),
  ],
);
