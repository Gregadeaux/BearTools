# Parts Library

Gives Claude real vendor parts while it designs: dimensions, mounting points, advice and STEP files. Claude reaches it through MCP, the standard way to give an AI assistant tools.

## The repository is public; the library is not

Only code is in git. On your computer, the catalog, the advice and the vendors' CAD files live in `data/parts`, which git ignores. The live site reads them from a private storage bucket. With no bucket set up, it reads the folder `PARTS_DIR` points at instead (`/data/parts` on Fly).

```text
data/parts/
├── catalog.json   parts and advice; the format is in _lib/types.ts
└── cad/           the STEP files that catalog.json names
```

**Never commit vendor CAD or `catalog.json`.** The web page is public too, so it doesn't show what is in the library.

## Tools

| Tool | What it does |
| --- | --- |
| `search_parts` | Finds parts by number or description: `WCP-0940`, `kraken x60`, `1.125 hex bearing`. Fractions work, and it can be limited to one vendor. |
| `get_part` | Everything about one part, with STEP links that work for 30 minutes. A description works if it fits exactly one part; otherwise it answers with the candidates instead of guessing. |

## Run it

1. Put `PARTS_KEY=` and the output of `openssl rand -hex 32` in `.env.local`.
2. Get the private `parts` folder from a mentor and put it in `data/`.
3. `npm run dev`, then connect Claude Code:

   ```bash
   claude mcp add --transport http parts http://localhost:3000/apps/parts/mcp --header "Authorization: Bearer YOUR_KEY"
   ```

claude.ai connectors take only an address, so there the key goes at the end: `https://beartools.fly.dev/apps/parts/mcp/YOUR_KEY`. Treat that address like a password. Addresses can end up in logs, so replace the key if it leaks.

## Set up the live site (maintainers)

1. `fly secrets set PARTS_KEY=...`, with a new key from `openssl rand -hex 32`.
2. `fly storage create -a beartools` makes a private Tigris bucket and gives the app its settings. Keep it private: don't pass `--public`.
3. It prints those settings once. Copy the lines for `AWS_ENDPOINT_URL_S3`, `AWS_REGION`, `BUCKET_NAME`, `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` into a file named `.env.bucket` (git ignores it). Not into `.env.local`, or your local site would read the live library.
4. Upload the library, now and after every change:

   ```bash
   node --env-file=.env.bucket src/app/apps/parts/_tools/upload.mjs
   ```

Downloads still go through this app, so people never see the bucket.

## Approve advice

Mentors read and approve advice at `/apps/parts/review`. Claude then says "approved by" with their name. Changing a note's text, its source or what it applies to makes it a draft again. Approvals are in the site's database, not in `catalog.json`, so uploading the catalog keeps them.

Each mentor has their own review key, which is what puts the right name on an approval. Make one key per mentor with `openssl rand -hex 32` and list them all, separated by commas:

```bash
fly secrets set PARTS_REVIEWERS="Ada=FIRST_KEY,Grace=SECOND_KEY" -a beartools
```

This replaces the whole list, so include everyone each time. Leaving someone out signs them out; what they approved stays approved. Never reuse `PARTS_KEY`: Claude has it, so it is refused here. To try the page locally, put `PARTS_REVIEWERS` in `.env.local`.

## Add a part

1. Check that the vendor allows it, then put its STEP file in `cad/`. Letters, digits, dots, hyphens and underscores only.
2. Add it to `parts` in `catalog.json`. If another vendor sells the same item, put that number in `otherNumbers` instead of adding it twice. Say where each value came from, and write `unknown` rather than leaving a gap or guessing.
3. Add advice to `notes`, for one part, a family (all 20DP gears) or an assembly. Use your own words and link the source. It is a draft until a mentor approves it on the review page.

Upload it, and the live site picks it up within a minute. A mistake in it (a duplicate number, advice for a part that doesn't exist, a missing source) stops the library and is written to the server log.

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: the public page that explains the library.
- `review/page.tsx`: where mentors approve advice.
- `mcp/[[...key]]/route.ts`: the MCP endpoint.
- `files/[file]/route.ts`: STEP downloads through temporary links.
- `_lib/types.ts`: the format of `catalog.json`.
- `_lib/catalog.ts`: reads and checks the catalog.
- `_lib/vendors.ts`: the vendors we take parts from. Add a new vendor here first.
- `_lib/search.ts`: search by number or description.
- `_lib/tools.ts`: the two tools.
- `_lib/storage.ts`: reads files from the bucket, or from the local folder.
- `_lib/s3.ts`: signs requests to the bucket.
- `_tools/upload.mjs`: copies the library to the bucket.
- `_tools/collect-rev.mjs`: collects REV Robotics' FRC parts, slowly, as their site asks. Run `pages`, then `files`.
- `_tools/measure.py`: measures every STEP file (needs Python with build123d).
- `_tools/build-rev.mjs`: turns those into catalog entries. Run it last, then upload.
- `_lib/reviewer.ts`: who may approve advice, and their sign-in.
- `_lib/approvals.ts`: reads approvals from the database.
- `_actions.ts`: sign in, sign out, approve, withdraw.
- `_db/schema.ts`: the approvals table.
- `_lib/access.ts`: the key and the temporary links.
