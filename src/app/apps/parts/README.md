# Parts Library

Gives Claude real vendor parts while it designs: dimensions, mounting points, advice and STEP files. Claude reaches it through MCP, the standard way to give an AI assistant tools.

## The repository is public; the library is not

Only code is in git. The catalog, the advice and the vendors' CAD files live in a private folder that git ignores: `data/parts` on your computer, `/data/parts` on Fly (or wherever `PARTS_DIR` points).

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

On Fly (maintainers): set the key with `fly secrets set PARTS_KEY=...` and copy the folder to `/data/parts` with `fly ssh sftp shell`.

## Add a part

1. Check that the vendor allows it, then put its STEP file in `cad/`. Letters, digits, dots, hyphens and underscores only.
2. Add it to `parts` in `catalog.json`. If another vendor sells the same item, put that number in `otherNumbers` instead of adding it twice. Say where each value came from, and write `unknown` rather than leaving a gap or guessing.
3. Add advice to `notes`, for one part, a family (all 20DP gears) or an assembly. Use your own words and link the source. `approvedBy` stays `null` until a mentor has checked it.

The catalog is read on every request, so no restart is needed. A mistake in it (a duplicate number, advice for a part that doesn't exist, a missing source) stops the library and is written to the server log.

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: the public page that explains the library.
- `mcp/[[...key]]/route.ts`: the MCP endpoint.
- `files/[file]/route.ts`: STEP downloads through temporary links.
- `_lib/types.ts`: the format of `catalog.json`.
- `_lib/catalog.ts`: reads and checks the catalog.
- `_lib/vendors.ts`: the vendors we take parts from. Add a new vendor here first.
- `_lib/search.ts`: search by number or description.
- `_lib/tools.ts`: the two tools.
- `_lib/access.ts`: the key and the temporary links.
