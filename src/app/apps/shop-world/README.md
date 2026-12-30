# Shop World

A 3D robot shop where the team shares ideas and builds on each other's. For everyone on team 930.

- **Shop floor**: one shop per season or project, with a circle for each subsystem. You walk around as a bear and see the others who are there right now.
- **Subsystem room**: every idea is a stack of pictures on the wall. Bears stand where their people are looking: in the circle of the subsystem they are in, and in front of the idea they have open.
- **Idea**: a flat map with all its cards, votes and replies. A card is a note, a drawing, a picture or a link. Anyone can build on any card. "Block" does everything for a new block without leaving the idea: a prompt for Claude with the idea already in it, and a place for the link to what Claude made.
- **Dressing room**: dress your bear.
- **Snap bench**: put a robot together from blocks and vote on the builds. "Try it on the bench" on a card brings its block along.
- **Who did what** (`/apps/shop-world/activity`, leads and admins): what people flagged, and everything anyone did. Anything can be hidden and put back there. If someone floods the shop, pick their name under "Who": you can hide everything they posted in the last hour, the last day or ever, and undo that with one button. Only admins can do that to a lead.

Leads still see hidden things in the shop, marked, for two weeks. After that they are only on the page "Who did what". Whoever made something that a lead hid sees that, and why, for the same two weeks.

Leads and admins open shops and subsystems, hide things that don't belong, and decide which card a block came from. On a new site there are no shops yet, so a lead starts with "New shop".

## Let Claude read it

Claude can read shops, ideas, votes, replies, pictures and recent updates. It can't change anything, and it never gets hidden things.

- On claude.ai: Settings → Connectors → Add custom connector, with the address `https://beartools.fly.dev/apps/shop-world/mcp`. Then sign in with your BearParts account.
- In Claude Code: `claude mcp add --transport http shop-world https://beartools.fly.dev/apps/shop-world/mcp`, then `/mcp` to sign in. With `npm run dev`, use `http://localhost:3000/apps/shop-world/mcp`; it needs no sign-in.

Then ask things like "What are the open questions about the intake?" or "What happened in the 2027 shop this week?"

## Try it with several people

`npm run dev` makes you a made-up admin. To be someone else, run this in the browser's console and reload. The role is `student`, `lead` or `admin`:

```js
document.cookie = "shop-world-dev=" + encodeURIComponent("Maya|student") + "; path=/";
```

Use a private window for a second person, and you will see each other's bears.

## Files

- `page.tsx`, `_components/`: the page around the 3D world, the idea map and all dialogs.
- `_three/`: the 3D world, the bears and the blocks. `_three/view.ts` is what the page and the world agree on.
- `_lib/`: what the server and the browser share: types, limits, outfits, blocks, and how cards form ideas.
- `_actions.ts`: every change people can make. Each one checks who is asking and writes a line in the log.
- `_server/data.ts`: reads a shop, and decides who may see what. Everything that shows cards uses it.
- `_server/store.ts`: runs changes one at a time and saves each together with its log line.
- `_server/hub.ts`, `_server/publish.ts`, `live/`: who is here right now, and telling open pages about changes.
- `_server/pictures.ts`, `_server/picture-parts.ts`, `pictures/`: drawings and photos, stored as files in `data/shop-world` (`/data/shop-world` on Fly).
- `_server/limits.ts`: how fast, and how much in a day, one person may do things.
- `_server/tools.ts`, `mcp/`: what Claude can look up.
- `_server/activity.ts`, `_server/sweep.ts`, `activity/`: the page "Who did what".
- `_server/about-me.ts`: what only one person hears, such as "a lead hid this" and which of their flags are still open.
- `_db/schema.ts`: the tables.
