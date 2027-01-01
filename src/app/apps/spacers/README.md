# Spacer Maker

Makes spacers for 3D printing. Set the outside (circle or hex), the hole (circle or universal hex) and the length, and download an STL or STEP file. **Mass print** takes a list of spacers with quantities, arranges them on a Bambu bed, and exports each plate as one file. **Add to BearParts** sends either one to BearParts.

Everything except sending to BearParts runs in the browser. The mass print list, printer and units are saved in that browser only (`localStorage`).

## Files

- `_lib/spacer.ts`: a spacer's sizes, its shape, the wall thickness, and the warnings and errors.
- `_components/spacer-form.tsx`, `_components/spacer-preview.tsx`: its fields and its picture.
- `_components/spacer-maker.tsx`: puts them in the shared page.

Writing files, arranging beds and sending to BearParts are shared with Pulley Maker. See `src/lib/printing/README.md`.

## Good to know

- The wall is measured at its thinnest place, which for a star is at a point.
