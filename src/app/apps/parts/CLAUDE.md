# Parts Library: decisions

These add to the repository's AGENTS.md. Read README.md first.

- It is a BearTools mini-app in TypeScript. CAD is measured offline, not by the server.
- The repository is public, so the catalog, advice, CAD and planning notes stay in the private `data/parts` folder. Never commit them, quote them in a pull request, or show them on the public page.
- For our team only: no public access, no reselling. Everything needs `PARTS_KEY`; with no key set, everything is refused.
- Parts come from vendors, by part number. This is not an inventory of our shop.
- Look-ups work by part number or description. When a description fits several parts, return the candidates; never pick one.
- Every value says whether it is from the vendor, measured, calculated or unknown. Never fill an unknown with a guess.
- Advice is a draft until a named mentor approves it. Agents never set `approvedBy`.
- Don't crawl vendor sites. Get the vendor's permission before importing in bulk.
- Don't use the Onshape API for bulk work; it has a yearly limit.
- Still to come: generated tubing and shaft stock, belt and gear spacing as calculations, and a page where mentors review advice (needs sign-in).
