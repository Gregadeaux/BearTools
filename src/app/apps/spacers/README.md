# Spacer Maker

Makes spacers for 3D printing. Set the outside (circle or hex), the hole (circle or universal hex) and the length, and download an STL or STEP file. **Mass print** takes a list of spacers with quantities, arranges them on a Bambu bed, and exports each plate as one file.

Everything except sending to BearParts runs in the browser. The mass print list, printer and units are saved in that browser only (`localStorage`).

## Files

- `_lib/spacer.ts`: a spacer's sizes, its outlines, the wall thickness, and the warnings and errors.
- `_lib/units.ts`: reading and writing lengths (`1/2`, `1 1/8`, `10mm`).
- `_lib/stl.ts`, `_lib/step.ts`: write the files.
- `_lib/printers.ts`: bed sizes.
- `_lib/nest.ts`: arranges parts on beds.
- `_lib/store.ts`: what is remembered between visits.
- `_lib/bearparts.ts`, `_actions.ts`: sending a file to BearParts.
- `_components/spacer-maker.tsx`: the page. `mass-print.tsx` is its second tab.

## Good to know

- All math is in millimetres. Inches exist only in what people type and read. Hole clearance and the space between parts are always in mm.
- Hex sizes are across the flats, like hex shaft is sold.
- **Universal hex** is a hex repeated at small turns and merged: 2, 3 or 4 hexes make 12, 18 or 24 points. Every hex in it is full size, so a hex shaft fits at every point.
- The wall is measured at its thinnest place, which for a star is at a point. Limits assume a 0.4 mm nozzle: under one line is an error, under three is a warning.
- STEP files are written by hand, with true cylinders, because spacers only need planes and cylinders. If you add another shape, open the result in a CAD program.
- **The plate is always centred on the bed.** Slicers put an imported file in the middle, whatever its coordinates say. `nest.ts` centres the group itself, then checks the blocked corner, so the picture matches where parts land.
- Bed sizes come from the profiles that ship with Bambu Studio. Update `printers.ts` from there, not from marketing pages: some printers reserve a corner or a side strip.

## Add to BearParts

**Add to BearParts** puts the file in the BearParts library, and on its 3D printing queue if asked, like BearParts' own Onshape panel.

- It calls the addresses that panel uses: `/api/onshape/subsystems` and `/api/onshape/import` on BearParts. Changing those there can break this button, so check both.
- BearParts accepts the person's own sign-in, because both sites share their accounts. The token stays on our server.
- The browser sends sizes and positions, and the server builds the file. A full plate is larger than a server action accepts.
- Without a subsystem, BearParts files the part under "Onshape imports", and its notification says "from Onshape". Changing that is up to BearParts.
- `npm run dev` has no sign-in, so the button explains that it can't send. `BEARPARTS_URL` points it at another copy of BearParts for testing.
