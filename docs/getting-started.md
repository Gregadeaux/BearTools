# Getting started

## What you need

- **Node.js 22 or newer**: <https://nodejs.org>. Check with `node -v`.
- **git**: <https://git-scm.com>. Check with `git --version`.
- A code editor and, if you like, an AI coding agent (Claude Code, Codex, Gemini CLI, GitHub Copilot, Cursor and others all work).

You don't need to install a database or Docker.

## Run the site

```bash
git clone <the repository address>
cd BearTools
npm install
npm run dev
```

Open <http://localhost:3000>. You should see the list of apps. The page updates when you save a file. Stop the server with Ctrl+C.

The first start creates `data/beartools.db`, your own private copy of the database. It is not shared with anyone and not saved in git.

## Find your way around

```text
src/app/apps/        every mini-app, one folder each   ← you work here
src/components/      pieces shared by all apps
src/lib/             shared code (app list, database)
drizzle/             database migrations (generated)
docs/                what you're reading
.agents/skills/      step-by-step guides for AI agents
AGENTS.md            the rules; agents read this first
```

More detail: [architecture.md](architecture.md).

## The commands you'll use

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the site on your computer |
| `npm run new:app -- my-app` | Creates a mini-app (add `--db` for the database) |
| `npm run db:generate` | Creates a migration after you change a `_db/schema.ts` |
| `npm run db:studio` | Opens a viewer for your local database |
| `npm run verify` | Runs every check. Do this before sharing work |

## Your first change

1. Make a branch: `git switch -c my-name/first-change`
2. Create an app: `npm run new:app -- my-name-playground`
3. Open <http://localhost:3000/apps/my-name-playground> and edit `src/app/apps/my-name-playground/page.tsx`.
4. Run `npm run verify`.
5. Follow [building-an-app.md](building-an-app.md) to go further.

## When something breaks

- **`npm install` fails**: check `node -v` says 22 or higher.
- **Port 3000 is in use**: another copy is running. Close it, or run `npm run dev -- --port 3001`.
- **The database looks wrong or a migration fails locally**: stop the server, delete the `data` folder, start again. You get a fresh, empty database.
- **Anything else**: copy the full error message. Ask your agent or a maintainer, and include the message.
