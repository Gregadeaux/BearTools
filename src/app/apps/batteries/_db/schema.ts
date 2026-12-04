import { sql } from "drizzle-orm";
import {
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

// Table names must start with "batteries_".

export const batteriesBatteries = sqliteTable(
  "batteries_batteries",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    name: text("name").notNull(),
    /** The year the battery was bought. */
    year: integer("year").notNull(),
    /** Set by hand when a battery misbehaves in a match, whatever its readings say. */
    fishy: integer("fishy", { mode: "boolean" }).notNull().default(false),
    fishyNote: text("fishy_note"),
    fishyAt: integer("fishy_at", { mode: "timestamp" }),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  // A name may be reused for a new battery, but not twice in the same year.
  (table) => [
    uniqueIndex("batteries_batteries_name_year_unique").on(
      table.name,
      table.year,
    ),
  ],
);

export const batteriesReadings = sqliteTable("batteries_readings", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  batteryId: integer("battery_id")
    .notNull()
    .references(() => batteriesBatteries.id, { onDelete: "cascade" }),
  /** Internal resistance in ohms, as the Battery Beak shows it. */
  resistance: real("resistance").notNull(),
  /** Open-load (no load) voltage in volts. */
  voltage: real("voltage").notNull(),
  /** Charge in percent, as the Battery Beak shows it. Empty for readings logged before this was recorded. */
  charge: real("charge"),
  measuredAt: integer("measured_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
