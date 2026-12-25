---
name: use-the-database
description: Adds or changes database tables for a BearTools mini-app and reads and writes rows with Drizzle ORM. Covers the schema file, table naming, generating migrations, getDb, Suspense, and server actions. Use when a mini-app needs to save, load, edit or delete data that must survive a page reload or be shared between people.
---

# Use the database

BearTools has one SQLite database shared by all mini-apps. Each app owns its own tables. You describe tables in TypeScript (Drizzle ORM), generate a migration file, and the server applies it the next time it starts.

Does the app really need it? Data that only matters in one browser can live in React state or `localStorage`. Use the database when data must outlive the browser or be seen by other people.

## 1. Describe the tables

File: `src/app/apps/<slug>/_db/schema.ts`. (`npm run new:app -- <slug> --db` creates it. For an existing app, create the file and set `usesDatabase: true` in `manifest.ts`.)

```ts
import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const gradeTrackerCourses = sqliteTable("grade_tracker_courses", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  title: text("title").notNull(),
  credits: integer("credits").notNull().default(3),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
});
```

Rules:

- **The table name starts with the slug, hyphens turned into underscores, then `_`**: app `grade-tracker` → `grade_tracker_courses`. `npm run check:apps` enforces this.
- Import column types from `drizzle-orm/sqlite-core` (not `pg-core` or `mysql-core`).
- SQLite has no boolean or date type: use `integer("done", { mode: "boolean" })` and `integer("due", { mode: "timestamp" })`.
- Only touch your own app's tables.

## 2. Generate the migration

```bash
npm run db:generate
```

This writes a new `.sql` file and updates `drizzle/meta/`. Read the SQL to see that it does what you meant. Commit those files with your change. Restart `npm run dev`; migrations run when the server starts.

Never edit or delete files in `drizzle/` by hand, and never change a migration that is already on the main branch. To change a table, edit `schema.ts` and generate again.

If the generator asks whether a column was renamed or created, answer truthfully; when unsure, stop and ask the person.

## 3. Read rows (server component)

```tsx
// src/app/apps/grade-tracker/_components/course-list.tsx
import { getDb } from "@/lib/db/client";
import { gradeTrackerCourses } from "../_db/schema";

export async function CourseList() {
  const db = await getDb();
  const courses = await db.select().from(gradeTrackerCourses);
  return (
    <ul>
      {courses.map((course) => (
        <li key={course.id}>{course.title}</li>
      ))}
    </ul>
  );
}
```

The component that calls `getDb()` **must be rendered inside `<Suspense>`**, or the build fails with an error about uncached data outside Suspense:

```tsx
// page.tsx
import { Suspense } from "react";

<Suspense fallback={<p className="text-sm text-muted-foreground">Loading…</p>}>
  <CourseList />
</Suspense>
```

Don't call `getDb()` in a file that has `"use client"`. The database only exists on the server.

## 4. Write rows (server action)

```ts
// src/app/apps/grade-tracker/_actions.ts
"use server";

import { refresh } from "next/cache";
import { requireMember } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { gradeTrackerCourses } from "./_db/schema";

export async function addCourse(formData: FormData) {
  await requireMember();
  const title = String(formData.get("title") ?? "").trim();
  if (!title || title.length > 100) return;

  const db = await getDb();
  await db.insert(gradeTrackerCourses).values({ title });
  refresh();
}
```

- **Start with `await requireMember();`** from `@/lib/auth/server`, so only approved members can run it.
- **Check every input on the server**, even if the form already checks it. Anyone can call a server action with any data.
- Call `refresh()` after a change so the page shows the new data.
- To show an error in the form, return a message from the action and show it, as `src/app/apps/batteries/_actions.ts` and `_components/log-reading-form.tsx` do. That form calls the action from its own `onSubmit`, so what the person typed stays put when the server says no.
- Update and delete need a `where`: `db.delete(table).where(eq(table.id, id))`, with `eq` from `drizzle-orm`. An update or delete without `where` changes every row.

## 5. Check it

- Add a row in the browser, reload, and see that it is still there.
- `npm run verify` passes.
- `npm run db:studio` opens a table viewer if you want to look at the data directly.

## Good to know

- Locally the database is the file `data/beartools.db`. It is not in git. Deleting the `data` folder gives you an empty database on the next start.
- There are no user accounts yet. Anything an app stores is visible to anyone who can open the app. Don't store passwords, personal details or anything private.
- The full reference app is `src/app/apps/batteries/`. More background: `docs/database.md`.
