import { buildFile, type Format } from "./files";
import type { Placed } from "./stl";

/** Builds the file in the browser and hands it to the person. */
export function download(parts: Placed[], name: string, format: Format) {
  const url = URL.createObjectURL(buildFile(parts, name, format));
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.${format}`;
  link.click();
  // Some browsers start reading the file only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
