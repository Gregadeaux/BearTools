# BearTools

One website, many small apps. Each app is built by students, usually with an AI coding agent, and they all share one look, one database and one deployment.

## Start here

```bash
npm install
npm run dev
```

Open <http://localhost:3000>. You need [Node.js 22 or newer](https://nodejs.org) and git. Full setup: [docs/getting-started.md](docs/getting-started.md).

## Make your own app

```bash
npm run new:app -- my-app --name "My App"
```

Then open <http://localhost:3000/apps/my-app> and edit `src/app/apps/my-app/page.tsx`. Add `--db` if the app needs to save data. Walkthrough: [docs/building-an-app.md](docs/building-an-app.md).

## Before you share your work

```bash
npm run verify
```

## Using an AI agent

Every agent should read [AGENTS.md](AGENTS.md) first. Most do automatically. It links to step-by-step skills in `.agents/skills/`. Tips for getting good results: [docs/working-with-ai.md](docs/working-with-ai.md).

## Documentation

| Document | What it covers |
| --- | --- |
| [AGENTS.md](AGENTS.md) | Rules, commands and definition of done, for agents and people |
| [docs/getting-started.md](docs/getting-started.md) | Setting up and running the site |
| [docs/architecture.md](docs/architecture.md) | How the project is organized and why |
| [docs/building-an-app.md](docs/building-an-app.md) | Building a mini-app step by step |
| [docs/styling.md](docs/styling.md) | The shared theme and ui-sdk |
| [docs/database.md](docs/database.md) | Tables, migrations, reading and writing |
| [docs/deployment.md](docs/deployment.md) | Fly.io and GitHub Actions |
| [docs/working-with-ai.md](docs/working-with-ai.md) | Working well with coding agents |

## Stack

Next.js 16, React 19, TypeScript, [ui-sdk](https://ui-sdk.dev) with Tailwind CSS 4, Drizzle ORM on SQLite (libSQL), deployed to Fly.io.
