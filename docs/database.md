# Database

BearTools has one SQLite database. Every mini-app that needs storage gets its own tables in it. Apps that don't need storage ignore all of this.

The step-by-step version is the `use-the-database` skill (`.agents/skills/use-the-database/SKILL.md`). This page explains how it works.

## The pieces

| Piece | Where | Job |
| --- | --- | --- |
| Schema | `src/app/apps/<slug>/_db/schema.ts` | Describes an app's tables in TypeScript |
| drizzle-kit | `npm run db:generate` | Compares all schemas with the last migration and writes the difference as SQL |
| Migrations | `drizzle/*.sql`, `drizzle/meta/` | The history of every change to the database, in order |
| Migrator | `src/lib/db/migrate.ts`, called from `src/instrumentation.ts` | Applies migrations that haven't run yet, every time the server starts |
| Client | `src/lib/db/client.ts` → `getDb()` | The connection your code uses |

## The life of a change

1. You edit `_db/schema.ts`.
2. `npm run db:generate` writes `drizzle/0003_some_name.sql`.
3. You restart `npm run dev`. The server sees a migration it hasn't applied and runs it on your local database.
4. You commit the schema **and** the `drizzle/` files.
5. After merge and deploy, the live server starts, sees the new migration, and runs it on the live database.

So the same SQL runs everywhere, in the same order. That is why you never edit or delete a migration that others already have: their database has run the old version, and yours would differ. To fix a mistake, change the schema and generate a new migration.

### When two people add migrations at the same time

Both branches create a migration with the same number, and git reports a conflict in `drizzle/meta/_journal.json`. Don't merge the files by hand. On the branch being merged second:

1. Take `main`'s version of the whole `drizzle/` folder.
2. Keep your `_db/schema.ts`.
3. Run `npm run db:generate` again.
4. Delete your local `data` folder and restart to check it applies cleanly.

Ask a maintainer if unsure.

## Where the data lives

| Environment | `DATABASE_URL` | Notes |
| --- | --- | --- |
| Your computer | not set → `file:./data/beartools.db` | Private to you, ignored by git. Delete `data/` to start over |
| Fly.io | `file:/data/beartools.db` (set in `fly.toml`) | On a persistent volume that survives deploys |

`DATABASE_URL` can also be a `libsql://` address of a hosted database, with `DATABASE_AUTH_TOKEN` as a secret. App code doesn't change.

## Why `getDb()` is async and needs Suspense

With Next.js Cache Components, pages are prepared ahead of time during the build. A database query must not run then: the build machine has no database, and each visitor should see current data. `getDb()` waits for a real request (it calls `connection()` from `next/server`) before returning. Next.js then requires that part of the page to sit inside `<Suspense>`, so it can send the rest of the page first and stream the data in.

## Rules

- Table names start with the app's slug: `grade_tracker_courses`. Checked by `npm run check:apps`.
- An app reads and writes only its own tables.
- Database code runs on the server only: server components, server actions (`"use server"`), route handlers.
- Start every server action with `await requireMember();` from `@/lib/auth/server`, and check all input in it.
- Updates and deletes always have a `where`.
- Every approved member can use every app, so anything not everyone may see has to be checked in the app itself. `src/app/apps/shop-world/_server/data.ts` is an example.
- People's accounts stay on BearParts. An app that needs to remember who did something stores the id from `getMember()`, and never sends that id to a browser.

## Limits to know about

- SQLite allows one writer at a time. That is fine for class-sized apps, and wrong for something expecting heavy simultaneous writes.
- The live site runs on one machine because the database is a file on that machine's volume.
- Backups: Fly.io takes daily volume snapshots (kept 5 days by default). See [deployment.md](deployment.md).

## Looking at data

```bash
npm run db:studio
```

Opens a browser view of your local database.
