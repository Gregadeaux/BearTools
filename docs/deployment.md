# Deployment

The site is set up to run on [Fly.io](https://fly.io) and to deploy from GitHub. Both are prepared but **not connected yet**: there is no Fly app and no GitHub repository until a maintainer does the steps below.

> Status: the `Dockerfile` has not been built yet (the machine this was set up on has no Docker). The Next.js build it runs passes locally. Expect to watch the first `fly deploy` closely.

## What's in the repo

| File | Job |
| --- | --- |
| `Dockerfile` | Builds the site into a small image (Next.js standalone output) |
| `.dockerignore` | Keeps `node_modules`, local data and secrets out of the image |
| `fly.toml` | The Fly app: region, port 3000, health check, volume at `/data`, machine size |
| `src/app/api/health/route.ts` | The health check Fly calls |
| `.github/workflows/ci.yml` | Runs `npm run verify` on every pull request and push to `main` |
| `.github/workflows/deploy.yml` | Deploys on push to `main`, once enabled |

## How the live site runs

- One Fly machine runs `node server.js` on port 3000.
- A Fly volume is mounted at `/data`. The database is `/data/beartools.db` (`DATABASE_URL` in `fly.toml`).
- On start, the server applies any new migrations from `/app/drizzle`, then serves requests.
- The machine stops when nobody is visiting and starts on the next request (a few seconds). Set `min_machines_running = 1` in `fly.toml` to keep it always on, at a higher cost.
- **Exactly one machine.** The database is a file on one volume; a second machine would have its own empty database.

## One-time setup

### 1. GitHub

```bash
gh repo create <owner>/beartools --private --source . --remote origin
git push -u origin main
```

Then, in the repository settings, protect `main`: require a pull request and require the `verify` check to pass.

### 2. Fly.io

```bash
fly auth login
```

1. Choose an app name (unique across all of Fly) and a region close to your users (`fly platform regions`). Set `app` and `primary_region` in `fly.toml`.
2. Create the app and its volume, in the same region:

   ```bash
   fly apps create <app-name>
   fly volumes create beartools_data --region <region> --size 1
   ```

3. Deploy:

   ```bash
   fly deploy
   ```

4. Check `https://<app-name>.fly.dev/api/health` returns `{"status":"ok"}`, then open the home page and sign the guestbook to confirm the database works.

### 3. Deploy from GitHub

1. Create a token that can only deploy this app: `fly tokens create deploy`
2. In GitHub → Settings → Secrets and variables → Actions:
   - **Secret** `FLY_API_TOKEN`: the token.
   - **Variable** `FLY_DEPLOY_ENABLED`: `true`.

Until that variable is set, the deploy workflow skips itself, so nothing fails before you're ready.

## Day to day

Merge a pull request into `main` → CI verifies → the deploy workflow ships it. To deploy by hand: `fly deploy`.

| Task | Command |
| --- | --- |
| Is it up? | `fly status` |
| What is it doing? | `fly logs` |
| Past releases | `fly releases` |
| Open a shell on the machine | `fly ssh console` |
| Set a secret | `fly secrets set NAME=value` |

## Secrets and settings

- Non-secret settings go in the `[env]` section of `fly.toml`.
- Secrets (API keys, tokens) are set with `fly secrets set` and never written in a file. List the variable's **name** in `.env.example` so others know it exists.
- Locally, values go in `.env.local`, which git ignores.

## The database in production

- Migrations run automatically on start. A broken migration stops the new version from starting; Fly keeps the old version running. Fix it with a new migration.
- Rolling back a release does not undo a migration.
- Backups: Fly snapshots volumes daily (`fly volumes snapshots list <volume-id>`). For a copy you control, `fly ssh sftp get /data/beartools.db`.
- Never run `fly volumes destroy` or `fly apps destroy` unless you intend to delete all data.

## Cost

A stopped machine costs only its storage. The defaults (`shared-cpu-1x`, 512 MB, 1 GB volume, stop when idle) are near the minimum. Check current prices at <https://fly.io/docs/about/pricing/>.
