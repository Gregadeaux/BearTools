# Architecture

## The idea

BearTools is a single Next.js application. Inside it live many **mini-apps** that have nothing to do with each other. One codebase means one setup, one look, one deployment and one place to learn. The risk of one codebase is that people step on each other, so the structure exists to keep each mini-app in its own box.

```text
┌──────────────────────────── BearTools (one Next.js app) ────────────────────────────┐
│                                                                                      │
│  Platform (shared, changes rarely)                                                   │
│    src/app/layout.tsx, globals.css   site frame and theme                            │
│    src/app/page.tsx                  overview page: lists the apps                   │
│    src/components/                   DashboardShell, AppFrame, AppIcon, Card         │
│    src/lib/apps/                     the app list (registry) and manifest type       │
│    src/lib/db/                       database connection and migrations              │
│    src/lib/printing/                 3D printable parts: STL, STEP, print beds       │
│    src/components/printing/          the pages and fields those apps share           │
│                                                                                      │
│  Mini-apps (independent, change often)                                               │
│    src/app/apps/elevator/     src/app/apps/batteries/        src/app/apps/<yours>/   │
│                                                                                      │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

Mini-apps depend on the platform. The platform never depends on a mini-app (except the registry, which lists them). Mini-apps never depend on each other.

## Anatomy of a mini-app

```text
src/app/apps/grade-tracker/        → URL /apps/grade-tracker
├── manifest.ts        name, description, accent color, status, usesDatabase, authors
├── layout.tsx         wraps pages in AppFrame and sets the page title
├── page.tsx           the first page
├── README.md          notes for the next person
├── settings/page.tsx  another page → /apps/grade-tracker/settings
├── api/export/route.ts  an API endpoint → /apps/grade-tracker/api/export
├── _components/       this app's React components
├── _lib/              this app's helper functions
├── _actions.ts        this app's server actions (writes)
└── _db/schema.ts      this app's database tables (optional)
```

Folders that start with `_` are private: Next.js never turns them into URLs. Everything an app needs sits in its folder, so deleting the folder (and its line in the registry) removes the app completely.

### The manifest and the registry

`manifest.ts` describes the app. `src/lib/apps/registry.ts` imports every manifest into one list, which the sidebar and the overview page show. Apps with `status: "draft"` appear locally but are hidden from both on the live site (the URL still works if you know it).

The registry is a plain list on purpose: you can read it and see every app. `npm run new:app` adds to it for you.

## The rules, and what enforces them

| Rule | Why | Enforced by |
| --- | --- | --- |
| An app has `manifest.ts`, `layout.tsx`, `page.tsx`, `README.md` | Every app is discoverable and documented | `npm run check:apps` |
| An app is in the registry | So it appears in the sidebar and overview | `npm run check:apps` |
| Apps don't import from other apps | Changing one app can never break another | `npm run check:apps` |
| Shared code doesn't import from apps | The platform works no matter which apps exist | `npm run check:apps` |
| Table names start with the app's slug | Apps can't collide in the shared database | `npm run check:apps` |
| Controls are ui-sdk components; colors are tokens | One consistent, accessible look that can be re-themed in one file | Review ([styling.md](styling.md)) |
| Code is typed and lint-clean and builds | It will run in production | `npm run verify`, and CI on every pull request |

## Request flow

- **A page** (`page.tsx`) is a server component. It renders on the server and can read the database. Parts that need interactivity are client components (`"use client"`).
- **Reading data**: a server component calls `getDb()` and must be inside `<Suspense>`. The static part of the page is sent immediately and the data streams in.
- **Writing data**: a form calls a server action (`"use server"`), which checks the input, writes, and calls `refresh()`.
- **Cache Components** is on (`cacheComponents: true`). Pages are static unless they read request-time data. See `node_modules/next/dist/docs/app/getting-started/caching.md`.

## Database

One SQLite file, reached through Drizzle ORM and libSQL. Each app declares its tables in its own `_db/schema.ts`; `drizzle-kit` reads all of them and writes migrations into `/drizzle`; the server applies pending migrations on startup (`src/instrumentation.ts`). Details: [database.md](database.md).

Why SQLite: nothing to install for students, and one small Fly.io machine with a volume is enough. The trade-off is that the site runs on a single machine. If it outgrows that, `DATABASE_URL` can point at a hosted libSQL (Turso) database without changing app code.

## Not built yet

These are deliberate gaps. Talk to a maintainer before adding any of them.

- **Automated tests.** There is no test runner yet.
- **File uploads, email, background jobs.**

## Changing the platform

Changes to `src/components`, `src/lib`, `src/app/layout.tsx`, `globals.css`, the scripts, or deployment affect every app. Make them in their own pull request, separate from app work, and update the docs and skills in the same change.
