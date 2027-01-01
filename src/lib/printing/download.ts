import { buildFile, type Format, type PlacedPart } from "./files";
import type { PartKind } from "./part";

/** Builds the file in the browser and hands it to the person. */
export function download<T>(
  kind: PartKind<T>,
  parts: PlacedPart<T>[],
  name: string,
  format: Format,
) {
  const url = URL.createObjectURL(buildFile(kind, parts, name, format));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.${format}`;
  link.click();
  // Some browsers start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
