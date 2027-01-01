# Printable parts

Shared by the apps that make parts for 3D printing: Spacer Maker and Pulley Maker. The screens they share are in `src/components/printing/`. A change here changes every one of those apps, so check them all.

## Files

- `part.ts`: `PartKind`, everything an app says about its part, and shared checks for walls and holes.
- `solid.ts`: `Solid`, the one description of a shape that everything else draws, writes or arranges.
- `shapes.ts`: circles, hexes and the universal hex hole.
- `units.ts`: reading and writing lengths (`1/2`, `1 1/8`, `10mm`).
- `stl.ts`, `step.ts`, `files.ts`, `download.ts`: write the files.
- `printers.ts`, `nest.ts`: bed sizes, and arranging parts on them.
- `store.ts`: the mass print list, kept in the browser (`localStorage`).
- `bearparts.ts`, `send.ts`: sending a file to BearParts. Server only.

## Adding an app

Create it with `npm run new:app`, describe the part in a `PartKind`, and give `PartMaker` a form and a preview. `src/app/apps/spacers` is the shortest example. Each app has its own `_actions.ts`, so each checks that the person is signed in.

## Good to know

- All math is in millimetres. Inches exist only in what people type and read. Clearances and the space between parts are always in mm.
- Hex sizes are across the flats, like hex shaft is sold.
- **Universal hex** is a hex repeated at small turns and merged: 2, 3 or 4 hexes make 12, 18 or 24 points. Every hex in it is full size, so a hex shaft fits at every point.
- Wall limits assume a 0.4 mm nozzle: under one line is an error, under three is a warning.
- A `Solid` is a hole with rings around it. Two rings at the same height are joined by a flat face, the same profile at two heights by an upright one, and two circles by a cone. One ring must sit clearly inside the next: shared edges make broken files. Extra holes (`through`) run from the bottom face to one flat face on top.
- STEP files are written by hand, with true cylinders and cones. If you add a shape, check that the STL is watertight and open the STEP in a CAD program.
- **The plate is always centred on the bed.** Slicers put an imported file in the middle, whatever its coordinates say. `nest.ts` centres the group itself, then checks the blocked corner, so the picture matches where parts land.
- Bed sizes come from the profiles that ship with Bambu Studio. Update `printers.ts` from there, not from marketing pages: some printers reserve a corner or a side strip.

## Add to BearParts

**Add to BearParts** puts the file in the BearParts library, and on its 3D printing queue if asked, like BearParts' own Onshape panel.

- It calls the addresses that panel uses: `/api/onshape/subsystems` and `/api/onshape/import` on BearParts. Changing those there can break this button, so check both.
- BearParts accepts the person's own sign-in, because both sites share their accounts. The token stays on our server.
- The browser sends sizes and positions, and the server builds the file. A full plate is larger than a server action accepts.
- Without a subsystem, BearParts files the part under "Onshape imports", and its notification says "from Onshape". Changing that is up to BearParts.
- `npm run dev` has no sign-in, so the button explains that it can't send. `BEARPARTS_URL` points it at another copy of BearParts for testing.
