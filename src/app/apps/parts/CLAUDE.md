# Parts Library: decisions

These add to the repository's AGENTS.md. Read README.md first.

- It is a BearTools mini-app in TypeScript. CAD is measured offline, not by the server.
- The repository is public, so the catalog, advice, CAD and planning notes stay in the private `data/parts` folder. Never commit them, quote them in a pull request, or show them on the public page.
- For our team only: no public access, no reselling. Everything needs `PARTS_KEY`; with no key set, everything is refused.
- Parts come from vendors, by part number. This is not an inventory of our shop.
- Look-ups work by part number or description. When a description fits several parts, return the candidates; never pick one.
- Every value says whether it is from the vendor, measured, calculated or unknown. Never fill an unknown with a guess.
- Advice is a draft until a named mentor approves it on `/apps/parts/review`. Agents never approve: don't sign in there with a real key, ask for one, or write to `parts_approvals`, except with made-up reviewers on a throwaway database when testing.
- Approvals live only in the database, tied to the note's exact wording, so replacing the catalog can't fake or erase one. An `approvedBy` in the catalog is ignored.
- `PARTS_KEY` never gives access to the review page: Claude holds that key.
- Don't crawl vendor sites. Get the vendor's permission before importing in bulk.
- Vendors: WestCoast Products, AndyMark, REV Robotics and The Thrifty Bot. Their sources and permission status are in the private `data/parts/VENDORS.md`; read it before importing anything.
- Use a vendor's published docs connector to draft advice, never to answer live requests. Read search results and full pages, not its generated answers, and never send it feedback.
- The live catalog and CAD are in a private Tigris bucket, always downloaded through this app.
- REV Robotics allows education programs non-commercial use (CC BY-NC-SA 4.0), so its parts can be imported: credit REV, and keep to the 10 seconds between requests its site asks for.
- Don't use the Onshape API for bulk work; it has a yearly limit.
- Still to come: generated tubing and shaft stock, and belt and gear spacing as calculations.
