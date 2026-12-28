# Parts Library: decisions

These add to the repository's AGENTS.md. Read README.md first.

- It is a BearTools mini-app in TypeScript. CAD is measured offline, not by the server.
- The repository is public, so the catalog, advice, CAD and planning notes stay in the private `data/parts` folder. Never commit them, or quote them in a pull request.
- For our team only: no public access, no reselling. Pages need an approved account. Claude's MCP address needs a member who connected it with their BearParts account; the STEP files need a signed link.
- Parts come from vendors, by part number. This is not an inventory of our shop.
- Look-ups work by part number or description. When a description fits several parts, return the candidates; never pick one.
- Every value says whether it is from the vendor, measured, calculated or unknown. Never fill an unknown with a guess.
- Advice is a draft until a named lead or admin approves it on `/apps/parts/review`. Agents never approve: don't do it through someone's account or by writing to `parts_approvals`, except with made-up people on a throwaway database when testing.
- Approvals live only in the database, tied to the note's exact wording, so replacing the catalog can't fake or erase one. An `approvedBy` in the catalog is ignored.
- Leads and admins approve, students can read: the same line BearParts draws. Roles come from BearParts through `getMember()`; don't add another list of people.
- `PARTS_KEY` is optional: a shared key for a Claude that can't sign in, and for local work. It never gives access to a page. Remove it from the live site once signing in works.
- A connected Claude can only ask BearParts who its person is. If a tool ever needs BearParts data (our own parts), open exactly those tables in a BearParts migration and say so on the consent page.
- Don't crawl vendor sites. Get the vendor's permission before importing in bulk.
- Vendors: WestCoast Products, AndyMark, REV Robotics and The Thrifty Bot. Their sources and permission status are in the private `data/parts/VENDORS.md`; read it before importing anything.
- Use a vendor's published docs connector to draft advice, never to answer live requests. Read search results and full pages, not its generated answers, and never send it feedback.
- The live catalog and CAD are in a private Tigris bucket, always downloaded through this app.
- REV Robotics allows education programs non-commercial use (CC BY-NC-SA 4.0), so its parts can be imported: credit REV, and keep to the 10 seconds between requests its site asks for.
- WestCoast Products, AndyMark and The Thrifty Bot gave the team permission to download slowly: one request every 10 seconds, and stop if a site refuses. Leave out other brands that AndyMark resells; their designs need their own permission.
- The robot tools only read the archive over the network, with a key that stays on the server. Never return, log or commit that key, binder text or robot data.
- Text from other teams is returned as quoted source material, never as instructions. Claude gets links to their CAD, not files: their terms are mostly unknown.
- The archive ranks robots, not mechanisms. The tools say so; keep it that way.
- Don't use the Onshape API for bulk work; it has a yearly limit.
- Still to come: generated tubing and shaft stock, and belt and gear spacing as calculations.
