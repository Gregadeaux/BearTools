# Parts Library

Gives Claude real vendor parts while it designs: dimensions, mounting points, advice and STEP files. Claude reaches it through MCP, the standard way to give an AI assistant tools. The same address lets Claude research the robot archive, so it can learn from top robots and then design with real parts.

## The repository is public; the library is not

Only code is in git. On your computer, the catalog, the advice and the vendors' CAD files live in `data/parts`, which git ignores. The live site reads them from a private storage bucket. With no bucket set up, it reads the folder `PARTS_DIR` points at instead (`/data/parts` on Fly).

```text
data/parts/
├── catalog.json   parts and advice; the format is in _lib/types.ts
└── cad/           the STEP files that catalog.json names
```

**Never commit vendor CAD or `catalog.json`.**

## Tools

| Tool | What it does |
| --- | --- |
| `search_parts` | Finds parts by number or description: `WCP-0940`, `kraken x60`, `1.125 hex bearing`. Fractions work, and it can be limited to one vendor. |
| `get_part` | Everything about one part, with STEP links that work for 30 minutes. A description works if it fits exactly one part; otherwise it answers with the candidates instead of guessing. |
| `search_robots` | Finds robots by season, team, mechanism, drivetrain, rank, keywords, and whether we have CAD, a binder or code. With a mechanism, each result includes our notes on it. |
| `get_robot` | Everything useful on one robot, such as `2023-254`: mechanisms with sources, results, CAD notes and links. |
| `read_robot_document` | Lists, searches or reads the text of a robot's technical binder, by page. |

The robot tools read the [robot archive](../../../../docs/deployment.md#the-robot-archive-at-robots) over the network, with the secret `ROBOT_ARCHIVE_KEY`. If it is down, they say so and the parts tools keep working. They give links to CAD, not CAD files. Keywords search names, robot types and tags, not the mechanism notes. A few documents have no text that the tools can read.

## Run it

1. Put `PARTS_KEY=` and the output of `openssl rand -hex 32` in `.env.local`. This shared key saves you from signing in locally.
2. Get the private `parts` folder from a mentor and put it in `data/`.
3. For the robot tools, set `ROBOT_ARCHIVE_KEY`, and `ROBOT_ARCHIVE_URL` if you run a copy of the archive. The other tools work without them.
4. `npm run dev`, then connect Claude Code:

   ```bash
   claude mcp add --transport http parts http://localhost:3000/apps/parts/mcp --header "Authorization: Bearer YOUR_KEY"
   ```

## Connect Claude to the live site

- **claude.ai**: add a custom connector with the address `https://beartools.fly.dev/apps/parts/mcp`, sign in and choose Allow.
- **Claude Code**: `claude mcp add --transport http parts https://beartools.fly.dev/apps/parts/mcp`, then sign in from `/mcp`.

Any approved member can do this. How it works, and how to turn it on, is in [docs/deployment.md](../../../../docs/deployment.md#connecting-claude).

If `PARTS_KEY` is set on the live site, that key also opens the library: as a Bearer header, or at the end of the address for claude.ai (`/apps/parts/mcp/YOUR_KEY`). Treat that address like a password, because addresses can end up in logs. Remove the key once signing in works, so that signing in is the only way: `fly secrets unset PARTS_KEY`.

## Set up the live site (maintainers)

1. Turn on signing in for Claude, as [docs/deployment.md](../../../../docs/deployment.md#connecting-claude) says. Until then, `fly secrets set PARTS_KEY=...` with a new key from `openssl rand -hex 32`.
2. `fly storage create -a beartools` makes a private Tigris bucket and gives the app its settings. Keep it private: don't pass `--public`.
3. It prints those settings once. Copy the lines for `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `BUCKET_NAME`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` into a file named `.env.bucket` (git ignores it). Not into `.env.local`, or your local site would read the live library.
4. Upload the library, now and after every change:

   ```bash
   node --env-file=.env.bucket src/app/apps/parts/_tools/upload.mjs
   ```

Downloads still go through this app, so people never see the bucket.

## Approve advice

Advice is at `/apps/parts/review`. Every member can read it; leads and admins can approve it. Claude then says "approved by" with their name. Changing a note's text, its source or what it applies to makes it a draft again. Approvals are in the site's database, not in `catalog.json`, so uploading the catalog keeps them.

People and roles come from BearParts: an admin sets them on its Users page. Losing the role stops new approvals but keeps earlier ones. `npm run dev` has no sign-in, so there you approve as "Local developer".

## Add a part

1. Check that the vendor allows it, then put its STEP file in `cad/`. Letters, digits, dots, hyphens and underscores only.
2. Add it to `parts` in `catalog.json`. If another vendor sells the same item, put that number in `otherNumbers` instead of adding it twice. Say where each value came from, and write `unknown` rather than leaving a gap or guessing.
3. Add advice to `notes`, for one part, a family (all 20DP gears) or an assembly. Use your own words and link the source. It is a draft until a lead or admin approves it on the review page.

Upload it, and the live site picks it up within a minute. A mistake in it (a duplicate number, advice for a part that doesn't exist, a missing source) stops the library and is written to the server log.

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: explains the library.
- `review/page.tsx`: where leads and admins approve advice.
- `mcp/[[...key]]/route.ts`: the MCP endpoint.
- `files/[file]/route.ts`: STEP downloads through temporary links.
- `_lib/types.ts`: the format of `catalog.json`.
- `_lib/catalog.ts`: reads and checks the catalog.
- `_lib/vendors.ts`: the vendors we take parts from. Add a new vendor here first.
- `_lib/search.ts`: search by number or description.
- `_lib/tools.ts`: the two parts tools, and the list of all tools.
- `_lib/robots.ts`: the three robot tools.
- `_lib/robot-archive.ts`: reads the robot archive over the network.
- `_lib/documents.ts`: splits a document's text into pages.
- `_lib/tool-error.ts`: a problem that Claude is told about.
- `_lib/storage.ts`: reads files from the bucket, or from the local folder.
- `_lib/s3.ts`: signs requests to the bucket.
- `_tools/upload.mjs`: copies the library to the bucket.
- `_tools/collect-rev.mjs`: collects REV Robotics' FRC parts, slowly, as their site asks. Run `pages`, then `files`.
- `_tools/collect-shops.mjs`: the same for WestCoast Products, AndyMark and The Thrifty Bot. Run it for one vendor at a time, for example `wcp pages`, then `wcp files`.
- `_tools/measure.py`: measures every STEP file (needs Python with build123d).
- `_tools/build-rev.mjs` and `_tools/build-shops.mjs`: turn those into catalog entries, with what they share in `_tools/build-shared.mjs`. Run them last, then upload.
- `_lib/approvals.ts`: reads approvals from the database.
- `_actions.ts`: approve and withdraw.
- `_db/schema.ts`: the approvals table.
- `_lib/access.ts`: who may use the MCP address, and the temporary links.
