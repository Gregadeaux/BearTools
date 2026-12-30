import "server-only";
import { sql, type SQL } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import type { LibSQLDatabase } from "drizzle-orm/libsql";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { getDb } from "@/lib/db/client";
import { shopWorldLog } from "../_db/schema";
import type { Asker } from "./me";

export type Db = LibSQLDatabase;

/** On globalThis because each address may load its own copy of this file. */
const shared = globalThis as { shopWorldQueue?: Promise<unknown> };

/**
 * Runs one change at a time: look, check, write, tell the others. So a check still holds when the write happens,
 * and live events go out in the order things happened. Never wait for the network in here.
 */
export async function inTurn<T>(work: (db: Db) => Promise<T>): Promise<T> {
  const db = await getDb();
  const mine = (shared.shopWorldQueue ?? Promise.resolve()).then(() => work(db));
  shared.shopWorldQueue = mine.catch(() => {});
  return mine;
}

const isBusy = (error: unknown): boolean =>
  error instanceof Error && (/SQLITE_BUSY|database is locked/.test(error.message) || isBusy(error.cause));

/** Another program, such as a backup or a second server, can hold the file for a moment. */
export async function whenFree<T>(run: () => Promise<T>): Promise<T> {
  for (let wait = 10; ; wait *= 2) {
    try {
      return await run();
    } catch (error) {
      if (!isBusy(error) || wait > 1500) throw error;
      await new Promise((resolve) => setTimeout(resolve, wait + Math.random() * wait));
    }
  }
}

/** All of it or none of it. A batch runs in one go, so the file is never locked while something else gets a turn. */
export const write = <T extends BatchItem<"sqlite">>(db: Db, steps: [T, ...BatchItem<"sqlite">[]]) =>
  whenFree(() => db.batch(steps));

/** In a batch: the id of the row the step before just added. */
export const newest = (table: SQLiteTable & { id: unknown }): SQL<number> =>
  sql<number>`(select max(${table.id}) from ${table})`;

export type LogEntry = {
  action: string;
  kind: "piece" | "reply" | "build" | "shop" | "area" | "person" | "picture" | "flag";
  id: number | string | SQL;
  shopId?: number | SQL | null;
  /** `title`: what the thing is called, so the log reads well on its own. `before` and `after`: what changed. */
  detail: { title: string; before?: unknown; after?: unknown; [more: string]: unknown };
};

export const logRow = (me: Asker, { action, kind, id, shopId = null, detail }: LogEntry) => ({
  personId: me.id,
  name: me.name,
  role: me.role,
  action,
  targetKind: kind,
  targetId: typeof id === "object" ? sql`cast(${id} as text)` : String(id),
  shopId,
  detail,
});

/** Goes in the same batch as the change it describes. */
export const logged = (db: Db, me: Asker, entry: LogEntry) => db.insert(shopWorldLog).values(logRow(me, entry));
