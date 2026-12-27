import "server-only";

import { createHash } from "node:crypto";

import { plainNumber } from "./search";
import { openFile } from "./storage";
import type { Catalog, Note, Part } from "./types";
import { VENDOR_NAMES } from "./vendors";

const KEEP_MS = 60_000;
let kept: { catalog: Catalog; until: number; hash: string } | undefined;

/** Read again after a minute, so a new catalog goes live soon after it is uploaded. */
export async function loadCatalog(): Promise<Catalog> {
  if (kept && kept.until > Date.now()) return kept.catalog;
  const file = await openFile("catalog.json");
  if (!file) throw new Error("catalog.json is missing");
  const json = await new Response(file.body).text();
  const hash = createHash("sha256").update(json).digest("hex");
  if (kept?.hash === hash) {
    // The same parts: keep what search has already worked out about them.
    kept.until = Date.now() + KEEP_MS;
    return kept.catalog;
  }
  const catalog = JSON.parse(json) as Catalog;
  check(catalog);
  kept = { catalog, until: Date.now() + KEEP_MS, hash };
  return catalog;
}

/** Catches the mistakes that would make the server hand out wrong or missing data. */
function check({ parts, notes }: Catalog) {
  const problems: string[] = [];
  const numbers = new Set<string>();
  const spellings = new Set<string>();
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
