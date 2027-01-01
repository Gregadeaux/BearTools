# Nesting Tool

Arranges flat parts on a sheet so they use as little material as possible. Add DXF or STEP files, set how many of each and the size of the sheet, and download a DXF of every sheet to cut. It works for the laser and for the CNC:

- **Laser**: parts with straight edges can be put right against each other, and that edge is then cut once (**Share cuts**). If you enter the width of the cut, outlines are moved by half of it so parts come out exact.
- **CNC**: a tool is too wide for shared cuts, so parts always stay the tool's diameter plus some extra apart. The DXF has the true outlines. Your CAM software puts the tool on the right side of them.

Parts can also come from BearParts: build a cut list there and choose **Open in nesting tool**. Files you add yourself are read in the browser and never uploaded. Each part has a checkbox for whether it goes on the sheet now, and the menu above the nest checks all parts of one material and thickness. The machine and sheet are saved in that browser only (`localStorage`). The parts aren't saved.

## Files

- `_components/nesting-tool.tsx`: the page. Holds the parts and turns the settings into a job.
- `_components/sheet-map.tsx`, `_components/use-zoom.ts`: the picture, and zooming it.
- `_components/use-nesting.ts`, `_lib/worker.ts`: run the nesting outside the page, so the page stays quick.
- `_lib/shape.ts`: the shapes everything uses: corners in millimetres, with arcs kept as arcs.
- `_lib/dxf-read.ts`, `_lib/step-read.ts`, `_lib/outline.ts`, `_lib/curves.ts`: read files into shapes.
- `_lib/nest.ts`: the search. `raster.ts` finds places quickly on a grid, and `exact.ts` then checks them with real geometry.
- `_lib/offset.ts`: moves outlines for the width of the laser's cut.
- `_lib/cuts.ts`, `_lib/dxf-write.ts`: merge shared edges, put the cuts in order, and write the DXF.
- `_lib/cut-link.ts`, `_lib/bearparts.ts`, `_actions.ts`: get a cut list from BearParts.

## The link from BearParts

BearParts opens `/apps/nesting?cut=p<id>x3.v<id>x1&machine=laser`: a part on the board (`p`) or a version in the library (`v`), and how many. The server then asks BearParts for those parts with the person's own sign-in, and the browser gets the files. The other half is in the BearParts repository, in `src/services/cut-list/` and `src/app/api/cut-list/`. Change both together.

To try it on your computer, run BearParts too and set `BEARPARTS_URL`, `AUTH_IN_DEV=1` and the Supabase values. `npm run dev` without those has no sign-in, so it can't open a cut list.

## Good to know

- The search tries many arrangements and keeps the best, so the same parts can come out a little differently each time. **Keep looking** gives it more time.
- Shared edges touch. The space between parts only counts where an edge isn't shared. Rounded corners next to a shared edge may come closer than that, because they curve away from it slowly.
- Small parts go into pockets of large ones first, and the score counts how much of the pockets is filled.
- It fills the sheet from the left and keeps what's left over in one piece.
- The layers in the DXF are in cutting order: `1_PARTS_IN_HOLES`, `2_HOLES`, `3_SHARED`, `4_OUTLINES`. Cut the outlines last, so a part doesn't move before its holes are done.
- A STEP file has to be a flat plate. Its largest flat face becomes the outline. Pockets and countersinks aren't in the DXF, and the page says so.
- A DXF without units is guessed from its size. The list has a button to switch it.
- Anything drawn twice counts once. Onshape draws every hole of a flat pattern twice. Bend lines are left out.
- Text, dimensions and points in a DXF are ignored.
- Nothing adds tabs, lead-ins or clamps. Do that in the laser or CAM software.
