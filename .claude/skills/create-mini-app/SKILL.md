---
name: create-mini-app
description: Creates a new mini-app in BearTools with the project's generator and fills in its manifest, first page and README. Use when someone asks for a new app, tool, project or page that is not part of an existing mini-app.
---

# Create a mini-app

A mini-app is one folder: `src/app/apps/<slug>/`. Its address is `/apps/<slug>`.

## 1. Agree on the basics first

Before creating anything, make sure you know these. Ask if you don't.

- **What it does**, in one sentence.
- **Slug**: lowercase letters, digits and hyphens, like `grade-tracker`. It becomes the URL and can't easily change later. Check `src/app/apps/` so it isn't taken.
- **Does it need to remember data** after the page is closed, or share data between people? If yes, it needs the database. If it only needs to remember things in one browser, it doesn't.

## 2. Run the generator

```bash
npm run new:app -- grade-tracker --name "Grade Tracker"
```

Add `--db` if it needs the database. Don't create the folder by hand: the generator also registers the app in `src/lib/apps/registry.ts`.

It creates:

```text
src/app/apps/grade-tracker/
├── manifest.ts      name, description, accent color, status, authors
├── layout.tsx       wraps the app in the shared frame; rarely needs changes
├── page.tsx         the first page
├── README.md        notes for the next person
└── _db/schema.ts    only with --db
```

## 3. Fill in the TODOs

- `manifest.ts`: write the real `description` and `authors`. `accent` is the app's color (`amber`, `rose`, `violet`, `blue`, `teal` or `green`); the generator picks one, change it if the person wants another. Leave `status: "draft"` until a maintainer says it is ready; drafts are hidden from the sidebar and overview on the live site but always visible locally.
- `README.md`: what the app does and anything surprising about it.

## 4. Build the first page

- Read `src/app/apps/elevator/` (no database) or `src/app/apps/batteries/` (database) and copy the shape.
- Put components in `_components/`, helpers in `_lib/`. Folders starting with `_` never become pages.
- `page.tsx` is a server component. A file needs `"use client"` at the top only if it uses `useState`, `useEffect` or event handlers like `onClick`.
- For more pages, add folders: `src/app/apps/grade-tracker/settings/page.tsx` is `/apps/grade-tracker/settings`.
- For the UI, follow the `build-beartools-ui` skill. For data, follow `use-the-database`.

## 5. Check it

```bash
npm run dev
```

Open `http://localhost:3000/apps/grade-tracker`. Then follow the `verify-your-work` skill.

## Don't

- Don't import from another app's folder. `npm run check:apps` fails if you do.
- Don't edit `src/components`, `src/lib` or `src/app/globals.css` for one app's needs. Keep app-specific things in the app.
- Don't rename a slug after others have used it without asking: it changes the URL and the database table names.
