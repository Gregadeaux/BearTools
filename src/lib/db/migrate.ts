import "server-only";

import { existsSync } from "node:fs";
import path from "node:path";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { getClient } from "./client";

/** Applies any SQL files in /drizzle that this database hasn't run yet. Safe to call on every start. */
export async function runMigrations(): Promise<void> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  if (!existsSync(path.join(migrationsFolder, "meta", "_journal.json"))) return;
  await migrate(drizzle(getClient()), { migrationsFolder });
}
