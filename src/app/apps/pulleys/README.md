# Pulley Maker

Makes HTD 5M (5 mm pitch) timing belt pulleys for 3D printing. Set the teeth, belt width, flanges and hole, and download an STL or STEP file. **Mass print** and **Add to BearParts** work as in Spacer Maker.

Everything except sending to BearParts runs in the browser. The mass print list and printer are saved in that browser only (`localStorage`).

## Files

- `_lib/pulley.ts`: a pulley's sizes, its shape, and the warnings and errors.
- `_lib/glyphs.ts`: the digits of the tooth count.
- `_components/pulley-form.tsx`, `_components/pulley-preview.tsx`: its fields and its picture.
- `_components/pulley-maker.tsx`: puts them in the shared page.

Writing files, arranging beds and sending to BearParts are shared with Spacer Maker. See `src/lib/printing/README.md`.

## Where the numbers come from

- **Outside diameter:** teeth × 5 / π, minus 1.143 mm. It matches Pfeifer Industries' 5 mm HTD table (24 teeth: 37.05 mm) and WCP's CAD.
- **Groove:** measured from WCP's 12 tooth pulley (WCP-0454): a 1.5 mm arc with 0.43 mm rounded tips. The 2.06 mm depth is close to WCP's larger pulleys, which measure 2.02 to 2.03 mm.
- Each groove is 0.1 mm larger all around than that (`GROOVE_ROOM`), because grooves print small. That makes it about as wide as on WCP's 24 tooth pulley. There is no field for it. Nobody has printed and measured one yet, so change the constant if the first prints fit badly.
- **Boss:** the inner race of a 1.125 in hex bearing measures 19.05 mm in REV's CAD and 19.2 to 19.3 mm in WCP's. The default is 19.05 mm (0.75 in), so it can't touch the shield on any of them.

## Good to know

- Sizes are in inches, and there is no unit selector. Belt width and hole clearance are in mm. Typing `10mm` in an inch box still works.
- The hole is round, or a plain hex for 1/2 in or 3/8 in shaft. There is no universal hex here.
- It prints as it stands, with the boss up. Flanges are flat outside and slope at 45 degrees inside, so the top one needs no support.
- The belt has 1 mm of extra room between the flanges.
- **Bolt circle** is off by default. It starts as six #10 screws on a 1.875 in circle, which needs a big pulley: the app says how many teeth. Hole clearance is added to bolt holes too.
- The tooth count is cut 0.6 mm into the boss side. It shrinks on small pulleys and moves out of the way of bolt holes, and is left off (with a warning) below 2.5 mm tall.
