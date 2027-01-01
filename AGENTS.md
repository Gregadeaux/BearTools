# BearTools: instructions for coding agents

BearTools is one Next.js website that hosts many small, unrelated apps ("mini-apps"), built by students of different skill levels with the help of AI agents. You are probably working on exactly one mini-app. Keep your changes inside it.

This file is the starting point for every agent (Claude, Codex, Gemini, Copilot, Cursor, Kimi, DeepSeek and others). Read it fully before changing anything.

## Stack

- Next.js 16 (App Router, `src/` directory, Cache Components on), React 19, TypeScript, npm.
- UI: `@ui-sdk/react` components with its default stylesheet, plus Tailwind CSS 4 for layout.
- Database (optional per app): SQLite through Drizzle ORM and libSQL.
- Hosting: Fly.io, built from the `Dockerfile`.

Your training data is likely out of date for Next.js 16 and does not include ui-sdk. Read the docs that ship in `node_modules` (paths below) instead of guessing.

## Where things are

| Path | What it is | May you edit it? |
| --- | --- | --- |
| `src/app/apps/<slug>/` | One mini-app. URL: `/apps/<slug>` | Yes, the app you were asked to work on |
| `src/app/apps/elevator/`, `src/app/apps/batteries/` | Good apps to learn from (without and with a database) | Read and copy; change only when asked to work on them |
| `src/components/` | Shared pieces: `DashboardShell` (sidebar and top bar), `AppFrame`, `AppIcon`, `Card` | Only when asked |
| `src/lib/apps/registry.ts` | The list of all apps | Only through `npm run new:app` |
| `src/lib/db/` | The shared database connection | Only when asked |
| `src/lib/printing/`, `src/components/printing/` | Shared by apps that make 3D printable parts (`spacers`, `pulleys`) | Only when asked |
| `src/app/globals.css` | The theme for every app | Only when asked |
| `drizzle/` | Generated database migrations | Never by hand; run `npm run db:generate` |
| `docs/` | Longer explanations for people and agents | Yes, keep it true |
| `.agents/skills/` | Step-by-step skills for agents | Yes; then run `npm run skills:sync` |
| `Dockerfile`, `fly.toml`, `.github/` | Deployment | Only when asked |

## Rules

1. **Stay in your app.** Change files only under `src/app/apps/<your-slug>/` unless the person asked for a shared change. If you think shared code needs to change, stop and say why before doing it.
2. **Apps never import from other apps.** Shared code lives in `src/components` and `src/lib`. Copying a few lines between apps is fine.
3. **Create apps with the generator**, not by hand: `npm run new:app -- <slug> [--name "Display Name"] [--db]`.
4. **Use ui-sdk components for every control** (buttons, inputs, selects, dialogs, tabs, menus...). Don't hand-write a `<button>`, `<input>` or `role=` widget, and don't add another UI library (no shadcn/ui CLI, Radix, MUI, Headless UI).
5. **Use theme tokens for color**: `bg-background`, `text-foreground`, `text-muted-foreground`, `bg-muted`, `border-border`, `bg-primary`, `text-primary-foreground`, `text-destructive`, `rounded-ui`, and the app's own color with `text-accent` and `bg-accent-soft`. Never hard-code colors like `bg-white`, `text-gray-500`, `bg-blue-600` or `#fff`: the theme can then no longer be changed in one place.
6. **Database tables belong to one app.** Define them in `src/app/apps/<slug>/_db/schema.ts`, and start every table name with the slug and an underscore (`batteries_readings`). Never read or write another app's tables.
7. **Database reads go through `getDb()`** from `@/lib/db/client`, in server code only, and the component that reads must be inside `<Suspense>`. Every server action starts with `await requireMember();` from `@/lib/auth/server`.
8. **Ask before adding an npm package.** Say what it is for and what the alternative without it would be.
9. **Never commit secrets.** No keys or passwords in code. Local values go in `.env.local` (ignored by git); document new variable names in `.env.example`.
10. **Don't delete or rewrite other people's work**, and don't run `git push --force`, `git reset --hard` or `fly` commands unless the person explicitly asked.

## Commands

```bash
npm install          # once, after cloning
npm run dev          # start the site at http://localhost:3000
npm run new:app -- my-app --db   # create a mini-app (drop --db if it stores nothing)
npm run db:generate  # after editing any _db/schema.ts: writes a migration into /drizzle
npm run verify       # lint + typecheck + app rules + skill copies + production build
```

Migrations are applied automatically each time the server starts. There is no separate "migrate" step.

## Definition of done

A task is finished only when all of these are true:

1. `npm run verify` exits with code 0. Run it; don't assume.
2. You opened the page in a browser (or asked the person to) and the feature works, including in a narrow window.
3. If you changed a `_db/schema.ts`, the new files in `/drizzle` are part of the change.
4. The app's `README.md` and `manifest.ts` still describe the app correctly.
5. You told the person what you changed, what you ran, and anything you could not check.

If a command fails, read the whole error, fix the cause, and run it again. Never "fix" a failure by deleting a check, adding `// @ts-ignore`, `any`, or `eslint-disable`.

## Skills

Skills are short step-by-step guides. If your tool loads skills automatically, it finds them in `.agents/skills/` (or `.claude/skills/`, an identical copy). If it does not, open the file and follow it.

| When you need to... | Read |
| --- | --- |
| Create a new mini-app | `.agents/skills/create-mini-app/SKILL.md` |
| Build or change any UI | `.agents/skills/build-beartools-ui/SKILL.md`, then `.agents/skills/ui-sdk/SKILL.md` |
| Store data | `.agents/skills/use-the-database/SKILL.md` |
| Check your work before saying "done" | `.agents/skills/verify-your-work/SKILL.md` |
| Save and share work with git | `.agents/skills/submit-your-work/SKILL.md` |
| Deploy to Fly.io (maintainers) | `.agents/skills/deploy-to-fly/SKILL.md` |

## ui-sdk

Before using ui-sdk, follow the `ui-sdk` skill if it's installed, and read `node_modules/@ui-sdk/react/docs/llms.txt`. To build a new component, also search `node_modules/@ui-sdk/react/docs/core.md` by heading, and read `rendering.md` next to it.

Each component has its own page, for example `node_modules/@ui-sdk/react/docs/components/select.md`. Read the page of every component you use; don't guess its parts or props.

## More documentation

- `docs/getting-started.md`: set up your computer and run the site.
- `docs/architecture.md`: how the project is organized and why.
- `docs/building-an-app.md`: a walk through building a mini-app.
- `docs/styling.md`: the theme, tokens and ui-sdk.
- `docs/database.md`: tables, migrations, reading and writing.
- `docs/deployment.md`: Fly.io and GitHub Actions.
- `docs/working-with-ai.md`: how to get good results from an agent in this repo.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
