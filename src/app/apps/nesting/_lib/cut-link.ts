/*
 * The link BearParts opens this app with: /apps/nesting?cut=...&machine=laser
 * Each part is p (a part on the board) or v (a version in the library), its id,
 * an x and how many: p1b4e28ba-2fa1-11d2-883f-0016d3cca427x3. Dots go between parts.
 * BearParts writes it in src/services/cut-list/cut-list.ts, so change both together.
 */
export type CutRef = { ref: string; quantity: number };

const ONE = /^([pv][0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})x(\d{1,3})$/;
const MAX_PARTS = 100;

/** The parts in a link. Anything that isn't one is left out. */
export function parseCut(text: string): CutRef[] {
  const found = new Map<string, number>();
  for (const one of text.split(".").slice(0, MAX_PARTS)) {
    const match = ONE.exec(one);
    const quantity = Number(match?.[2]);
    if (match && quantity > 0) found.set(match[1], (found.get(match[1]) ?? 0) + quantity);
  }
  return [...found].map(([ref, quantity]) => ({ ref, quantity }));
}
