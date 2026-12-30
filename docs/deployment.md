# Deployment

The site runs on [Fly.io](https://fly.io) at <https://beartools.fly.dev>, as the Fly app `beartools` in region `iad`. The code is at <https://github.com/Gregadeaux/BearTools>.

**Every push to `main` goes live.** Fly is connected to the GitHub repository (set up with Fly Launch in the Fly dashboard) and builds and deploys each new commit on `main` by itself, a few minutes after the push. Fly does not wait for CI, so a commit that fails `npm run verify` is still deployed: run `npm run verify` before merging.

## What's in the repo

| File | Job |
| --- | --- |
| `Dockerfile` | Builds the site into a small image (Next.js standalone output) |
| `.dockerignore` | Keeps `node_modules`, local data and secrets out of the image |
| `fly.toml` | The Fly app: region, port 3000, health check, volume at `/data`, machine size |
| `src/app/api/health/route.ts` | The health check Fly calls |
| `.github/workflows/ci.yml` | Runs `npm run verify` on every pull request and push to `main` |
| `.github/workflows/deploy.yml` | A second way to deploy, from GitHub Actions. Switched off; see below |

## How the live site runs

- One Fly machine runs `node server.js` on port 3000.
- A Fly volume is mounted at `/data`. The database is `/data/beartools.db` (`DATABASE_URL` in `fly.toml`).
- On start, the server applies any new migrations from `/app/drizzle`, then serves requests.
- The machine stops when nobody is visiting and starts on the next request (a few seconds). Set `min_machines_running = 1` in `fly.toml` to keep it always on, at a higher cost.
- **Exactly one machine.** The database is a file on one volume; a second machine would have its own empty database.

## Don't let Fly rewrite `fly.toml`

Fly Launch replaces `fly.toml` with its own version and opens a pull request for it. Its version set `internal_port = 8080`, but the `Dockerfile` starts the server on port 3000, so the site answered 503 until the port was put back. If Fly ever offers new files again, check before merging that `internal_port` is still 3000, that `[[mounts]]` still points `beartools_data` at `/data`, and that the health check is still `/api/health`.

## Setting it up again from nothing

This is already done. The steps are here for a new copy of the site, or for deploying by hand with the `fly` command line.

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

4. Check `https://<app-name>.fly.dev/api/health` returns `{"status":"ok"}`, then open Battery Health and add a battery to confirm the database works. Deploy once more and check the battery is still there: that proves the volume is attached.

### 3. Deploy from GitHub Actions instead of Fly's own connection

Use this only if Fly's GitHub connection is turned off; with both on, every push deploys twice. Its advantage is that it runs `npm run verify` first and does not deploy if that fails.

1. Create a token that can only deploy this app: `fly tokens create deploy`
2. In GitHub → Settings → Secrets and variables → Actions:
   - **Secret** `FLY_API_TOKEN`: the token.
   - **Variable** `FLY_DEPLOY_ENABLED`: `true`.

Until that variable is set, the deploy workflow skips itself, so nothing fails before you're ready.

## Day to day

Merge a pull request into `main` → Fly builds and deploys it. CI runs `npm run verify` at the same time, but does not hold the deploy back. To deploy by hand: `fly deploy`.

The first request after a quiet spell can take a few seconds, or fail once with a 503, while the machine starts.

| Task | Command |
| --- | --- |
| Is it up? | `fly status` |
| What is it doing? | `fly logs` |
| Past releases | `fly releases` |
| Open a shell on the machine | `fly ssh console` |
| Set a secret | `fly secrets set NAME=value` |

## The robot archive at /robots

`/robots` is a separate Fly app, `beartools-robots`, with its own code and private storage. `src/proxy.ts` checks that the visitor is an approved member and passes every address under `/robots` on to it, so it looks like part of this site. BearTools holds none of its files, and a problem in one does not stop the other.

The archive answers only requests that carry the secret `ROBOT_ARCHIVE_KEY`, 32 characters or more. Set the same value on both apps. If they differ, `/robots` shows a page saying that the archive opens through BearTools. `ROBOT_ARCHIVE_URL` changes the archive's address, for example while testing. The Parts Library's MCP tools for robots read the archive with the same key.

## Sign-in

Nobody sees anything without an approved account. People sign in with Google through the Supabase project of [BearParts](https://bearparts.fly.dev), so both sites share one list of people. An admin approves people, changes roles and takes access away on BearParts' Users page. Taking access away reaches BearTools within a minute.

- `src/proxy.ts` runs before every page, file and server action, and lists the few open addresses.
- Every server action also starts with `await requireMember()`.
- An app that needs the person's name or role calls `getMember()` from `@/lib/auth/server`, and `isLead(member)` from `@/lib/auth/access` for what only leads and admins may do. `src/app/apps/parts/_actions.ts` is an example.
- The Parts Library's `mcp` and `files` addresses are open in `src/proxy.ts`, because Claude has no cookie. They check its token or a signed link themselves. The same goes for Shop World's `mcp` address. See the next section.
- In Supabase, under Authentication → URL Configuration → Redirect URLs, `https://beartools.fly.dev/auth/callback` must be listed. Without it, people land on BearParts after signing in.
- `npm run dev` needs no sign-in. Set `AUTH_IN_DEV=1` to work on sign-in itself, and add `http://localhost:3000/auth/callback` to the redirect URLs.

## Connecting Claude

A member can connect Claude to an MCP address of this site, such as `/apps/parts/mcp` or `/apps/shop-world/mcp`, with their own account. Claude asks `/.well-known/oauth-protected-resource/...` where to sign in, Supabase's OAuth server sends the person to BearParts' `/oauth/consent`, BearParts passes them on to ours, and they choose Allow. That page only approves Claude: any app can register with Supabase under any name, so it goes by the address the answer is sent to.

Supabase gives a connected app the person's full access. BearParts' migration 0031 takes that away again: all such an app can do is ask who the person is, with `connected_member()`. So turn it on in this order:

1. Merge BearParts' pull request, apply its migration 0031, and check that `https://bearparts.fly.dev/oauth/consent` leads here.
2. Deploy BearTools.
3. In Supabase, under Authentication → OAuth Server: enable it, set the authorization path to `/oauth/consent`, and allow dynamic client registration.

Taking someone's access away on BearParts also cuts off their Claude, on its next request.

One yes counts for every MCP address of this site, because the sign-in only says who the person is. So the consent page names everything Claude can read through all of them, and has to be updated with each new one.

To add another MCP address, list it in `MCP_PATHS` in `src/lib/auth/connected-apps.ts`, let it through in `src/proxy.ts`, and check every request with `whoConnected()`, as `src/app/apps/parts/_lib/access.ts` does. If it needs BearParts data, open exactly those tables for reading in a BearParts migration, and say so on the consent page.

## Secrets and settings

- Non-secret settings go in the `[env]` section of `fly.toml`.
- Secrets (API keys, tokens) are set with `fly secrets set` and never written in a file. List the variable's **name** in `.env.example` so others know it exists.
- Locally, values go in `.env.local`, which git ignores.

## The database in production

- Migrations run automatically on start. A broken migration stops the new version from starting; Fly keeps the old version running. Fix it with a new migration.
- Rolling back a release does not undo a migration.
- Deleting an app's `_db/schema.ts` and running `npm run db:generate` writes a migration that drops its tables, and their rows are gone from the live site for good on the next deploy.
- Shop World keeps its drawings and photos as files in `/data/shop-world`, on the same volume. It stops taking pictures when less than 200 MB is free, so the database always has room. Pictures that were on no card after a day are deleted.
- Backups: Fly snapshots volumes daily (`fly volumes snapshots list <volume-id>`). For a copy you control, `fly ssh sftp get /data/beartools.db`. It does not include Shop World's pictures.
- Never run `fly volumes destroy` or `fly apps destroy` unless you intend to delete all data.

## Cost

A stopped machine costs only its storage. The defaults (`shared-cpu-1x`, 512 MB, 1 GB volume, stop when idle) are near the minimum. Check current prices at <https://fly.io/docs/about/pricing/>.
