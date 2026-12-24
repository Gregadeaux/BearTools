import "server-only";

import { readFile } from "node:fs/promises";
import path from "node:path";
import { plainNumber } from "./search";
import type { Catalog, Note, Part } from "./types";
import { VENDOR_NAMES } from "./vendors";

/** The private folder: catalog.json and cad/. Never in git, because the repository is public. */
export function partsDir(): string {
  return (
    process.env.PARTS_DIR ||
    (process.env.NODE_ENV === "production" ? "/data/parts" : "./data/parts")
  );
}

export function cadPath(file: string): string {
  return path.join(/* turbopackIgnore: true */ partsDir(), "cad", file);
}

/** Read on every request, so a new catalog is live as soon as it is copied into place. */
export async function loadCatalog(): Promise<Catalog> {
  const file = path.join(/* turbopackIgnore: true */ partsDir(), "catalog.json");
  const catalog = JSON.parse(await readFile(file, "utf8")) as Catalog;
  check(catalog);
  return catalog;
}

/** Catches the mistakes that would make the server hand out wrong or missing data. */
function check({ parts, notes }: Catalog) {
  const problems: string[] = [];
  const numbers = new Set<string>();
  const spellings = new Set<string>();
  const files = new Set<string>();
  const families = new Set(parts.flatMap((part) => part.families));
  const assemblies = new Set(parts.flatMap((part) => part.assemblies));

  for (const part of parts) {
    for (const number of [part.number, ...(part.otherNumbers ?? [])]) {
      const spelling = plainNumber(number);
      if (spellings.has(spelling)) problems.push(`${number} is listed twice`);
      spellings.add(spelling);
    }
    numbers.add(part.number);
    if (!VENDOR_NAMES.includes(part.vendor)) {
      problems.push(`${part.number} has an unknown vendor: ${part.vendor}`);
    }
    for (const { file } of part.files) {
      if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(file)) {
        problems.push(`${part.number} has an unsafe file name: ${file}`);
      }
      if (files.has(file)) problems.push(`${file} is used twice`);
      files.add(file);
    }
  }
  for (const note of notes) {
    const known = { part: numbers, family: families, assembly: assemblies }[note.level];
    if (!known?.has(note.key)) {
      problems.push(`note ${note.id} points at ${note.level} "${note.key}", which no part has`);
    }
    if (note.sourceType !== "mentor" && note.sourceType !== "reasoned" && !note.sourceUrl) {
      problems.push(`note ${note.id} has no source link`);
    }
  }
  if (problems.length > 0) throw new Error(`catalog.json: ${problems.join("; ")}`);
}

export function notesFor(part: Part, notes: Note[]): Note[] {
  return notes.filter(
    (note) =>
      (note.level === "part" && note.key === part.number) ||
      (note.level === "family" && part.families.includes(note.key)) ||
      (note.level === "assembly" && part.assemblies.includes(note.key)),
  );
}
