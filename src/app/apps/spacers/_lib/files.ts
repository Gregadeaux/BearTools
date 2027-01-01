import { buildStep } from "./step";
import { buildStl, type Placed } from "./stl";

export type Format = "stl" | "step";

/** The finished file. `name` has no extension and must be plain ASCII. */
export function buildFile(parts: Placed[], name: string, format: Format): Blob {
  return format === "stl"
    ? new Blob([buildStl(parts)], { type: "model/stl" })
    : new Blob([buildStep(parts, name)], { type: "model/step" });
}
