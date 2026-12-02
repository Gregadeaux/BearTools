---
name: deploy-to-fly
description: Deploys BearTools to Fly.io and diagnoses a failed or unhealthy deployment. Covers first-time setup (app, volume, GitHub secret), routine deploys, logs, and the database volume. Use only when a maintainer asks to set up, deploy, roll back or debug the live site.
---

# Deploy to Fly.io

Deploying changes the live site for everyone. Only do it when a maintainer asks, and confirm before any command marked **(changes production)**.

Full background is in `docs/deployment.md`. Read it first if you haven't.

## How it fits together

- `Dockerfile` builds the Next.js standalone server.
- `fly.toml` describes the app: port 3000, health check at `/api/health`, and a volume mounted at `/data`.
- The database is the file `/data/beartools.db` on that volume. Migrations run when the server starts.
- Because the database is a file on one volume, the app runs on **exactly one machine**. Never scale to more.

## First-time setup

Needs `fly auth login` done by the person (never ask for or type their password or token).

1. Pick a globally unique app name and a region near the users (`fly platform regions`). Put both in `fly.toml` (`app`, `primary_region`).
2. Create the app **(changes production)**: `fly apps create <name>`
3. Create the volume in the same region **(changes production)**: `fly volumes create beartools_data --region <region> --size 1`
4. Deploy **(changes production)**: `fly deploy`
5. Check: `fly status`, then open `https://<name>.fly.dev/api/health` and the home page.

To deploy automatically from GitHub:

1. The person creates a deploy token: `fly tokens create deploy` and saves it as the repository secret `FLY_API_TOKEN` (GitHub → Settings → Secrets and variables → Actions). The token must never appear in chat, code or logs.
2. They add the repository **variable** `FLY_DEPLOY_ENABLED` with the value `true`.
3. From then on, every push to `main` runs `.github/workflows/deploy.yml`.

## Routine deploy

Normally: merge to `main` and let GitHub Actions do it. By hand:

```bash
npm run verify
fly deploy          # (changes production)
fly status
```

## When it goes wrong

| Symptom | Look at |
| --- | --- |
| Build fails | The build log. Reproduce with `npm run build` locally |
| Deploy hangs on health checks | `fly logs`. The server didn't start or `/api/health` isn't answering on port 3000 |
| Crash at start mentioning SQL or migration | A migration failed. Read the SQL named in the log; fix forward with a new migration. Don't delete the volume |
| "unable to open database file" | The volume isn't mounted at `/data`: `fly volumes list`, check `[mounts]` in `fly.toml` |
| Site is slow on first visit | Expected: the machine stops when idle and starts on the next request |

Roll back **(changes production)**: `fly releases`, then `fly deploy --image <previous image>`. A rollback does not undo database migrations.

## Secrets

`fly secrets set NAME=value` **(changes production)**, run by the person. Add the name (not the value) to `.env.example`.

## Never

- Never run `fly volumes destroy`, `fly apps destroy` or `fly scale count` above 1. The first two delete all data.
- Never paste tokens into files, commits or chat.
