import type { PartKind } from "./part";
import type { Placed, Solid } from "./solid";
import { buildStep } from "./step";
import { buildStl } from "./stl";

export type Format = "stl" | "step";

/** A part and where its centre goes on the bed. */
export type PlacedPart<T> = { part: T; x: number; y: number };

/** Builds each size once, however many copies there are. */
export function placeSolids<T>(kind: PartKind<T>, parts: PlacedPart<T>[]): Placed[] {
  const solids = new Map<T, Solid>();
  return parts.map(({ part, x, y }) => {
    const solid = solids.get(part) ?? kind.solid(part);
    solids.set(part, solid);
    return { solid, x, y };
  });
}

/** The finished file. `name` has no extension and must be plain ASCII. */
export function buildFile<T>(
  kind: PartKind<T>,
  parts: PlacedPart<T>[],
  name: string,
  format: Format,
): Blob {
  const placed = placeSolids(kind, parts);
  return format === "stl"
    ? new Blob([buildStl(placed)], { type: "model/stl" })
    : new Blob([buildStep(placed, name)], { type: "model/step" });
}
