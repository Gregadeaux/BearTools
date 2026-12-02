import "server-only";

import { mkdirSync } from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import { connection } from "next/server";

const DEFAULT_URL = "file:./data/beartools.db";

export function databaseUrl(): string {
  return process.env.DATABASE_URL || DEFAULT_URL;
}

let client: Client | undefined;

/** The raw connection. App code should use getDb() instead. */
export function getClient(): Client {
  if (!client) {
    const url = databaseUrl();
    if (url.startsWith("file:")) {
      mkdirSync(path.dirname(path.resolve(url.slice("file:".length))), {
        recursive: true,
      });
    }
    client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN });
  }
  return client;
}

let db: LibSQLDatabase | undefined;

/**
 * The shared database, for server components, server actions and route handlers.
 * It waits for a real request first, so a query never runs while the site is being built.
 * In a page, the component that calls this must sit inside <Suspense>.
 */
export async function getDb(): Promise<LibSQLDatabase> {
  await connection();
  db ??= drizzle(getClient());
  return db;
}
