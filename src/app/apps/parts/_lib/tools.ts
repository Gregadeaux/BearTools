import "server-only";

import { fileLink } from "./access";
import { loadApprovals } from "./approvals";
import { loadCatalog, notesFor } from "./catalog";
import { baseNumber, search, type Match } from "./search";
import { fileSize } from "./storage";
import { callRobotTool, ROBOT_TOOLS } from "./robots";
import { ToolError } from "./tool-error";
import type { Part } from "./types";
import { VENDOR_NAMES } from "./vendors";

const query = {
  type: "string",
  minLength: 1,
  maxLength: 200,
};

export const TOOLS = [
  {
    name: "search_parts",
    title: "Search parts",
    description:
      'Find real vendor (COTS) parts for an FRC robot by part number or description, such as "WCP-0940", "REV-21-1650", "kraken x60" or "1.125 hex bearing". Sizes are in inches unless marked mm; fractions work. Returns part numbers to pass to get_part. If a result lists missing words, it is not a full match: check before using it.',
    inputSchema: {
      type: "object",
      properties: {
        query: { ...query, description: "Part number, name or description." },
        vendor: {
          type: "string",
          enum: VENDOR_NAMES,
          description: "Only this vendor's parts. Leave out to compare vendors.",
        },
      },
      required: ["query"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "get_part",
    title: "Get part",
    description:
      "Get one part: dimensions, where it mounts in the CAD file's own axes, advice on using it, and temporary download links for its STEP files. Use this instead of modelling a vendor part from memory. Accepts a part number, or a description that fits exactly one part. Each value says whether it came from the vendor, was measured from CAD, or is unknown; never fill in an unknown yourself.",
    inputSchema: {
      type: "object",
      properties: {
        part: { ...query, description: "Part number (best) or an unambiguous description." },
      },
      required: ["part"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  ...ROBOT_TOOLS,
];

function text(args: unknown, name: string): string {
  const value = (args as Record<string, unknown> | undefined)?.[name];
  if (typeof value !== "string" || !value.trim() || value.length > 200) {
    throw new ToolError(`"${name}" must be text of 1 to 200 characters.`);
  }
  return value.trim();
}

const summary = ({ part, missing }: Match) => ({
  number: part.number,
  name: part.name,
  vendor: part.vendor,
  category: part.category,
  ...(missing.length > 0 && { missingWords: missing }),
});

/** One line per product: fifty options of one gearbox must not hide every other gearbox. */
function grouped(matches: Match[]) {
  const products = new Map<string, Match[]>();
  for (const match of matches) {
    const base = baseNumber(match.part.number);
    products.set(base, [...(products.get(base) ?? []), match]);
  }
  return [...products].map(([base, options]) => ({
    ...summary(options[0]),
    ...(options.length > 1 && {
      otherOptions: `${options.length - 1} more match. Call get_part with "${base}" to list this product's options.`,
    }),
  }));
}

async function describe(request: Request, part: Part) {
  const notes = notesFor(part, (await loadCatalog()).notes);
  const approvals = await loadApprovals(notes);
  const files = await Promise.all(
    part.files.map(async ({ file, label, warning }) => {
      const bytes = await fileSize(`cad/${file}`);
      return bytes !== null
        ? { label, bytes, url: fileLink(request, file), ...(warning && { warning }) }
        : { label, unavailable: "This CAD file is missing from the server." };
    }),
  );
  return {
    number: part.number,
    name: part.name,
    vendor: part.vendor,
    ...(part.otherNumbers && { otherNumbers: part.otherNumbers }),
    category: part.category,
    specs: part.specs,
    mounting: part.mounting,
    advice: notes.map((note) => {
      const approval = approvals.get(note.id);
      return {
        id: note.id,
        appliesTo: `${note.level}: ${note.key}`,
        status: approval?.current
          ? `approved by ${approval.reviewer}`
          : "draft, not reviewed by a lead or admin",
        text: note.text,
        sourceType: note.sourceType,
        sourceUrl: note.sourceUrl,
        confidence: note.confidence,
        lastChecked: note.lastChecked,
      };
    }),
    files,
    filesNote: "Links work for 30 minutes. Call get_part again for new ones.",
    links: part.links,
  };
}

export async function callTool(request: Request, name: string, args: unknown) {
  // First, so that robots work without the parts catalog, and parts without the robot archive.
  const robots = await callRobotTool(name, args);
  if (robots) return robots;

  const { parts } = await loadCatalog();

  if (name === "search_parts") {
    const wanted = text(args, "query");
    const vendor = (args as { vendor?: unknown }).vendor;
    if (vendor !== undefined && !VENDOR_NAMES.includes(vendor as string)) {
      throw new ToolError(`"vendor" must be one of: ${VENDOR_NAMES.join(", ")}.`);
    }
    const from = vendor === undefined ? parts : parts.filter((part) => part.vendor === vendor);
    const { kind, matches } = search(from, wanted);
    const results = grouped(matches);
    return {
      match: kind,
      results: results.slice(0, 10),
      ...(results.length > 10 && { more: results.length - 10 }),
      ...(kind === "none" && {
        note: `Nothing in the library matches. It holds ${parts.length} parts so far; do not substitute a remembered part number.`,
      }),
    };
  }

  if (name === "get_part") {
    const wanted = text(args, "part");
    const { kind, matches } = search(parts, wanted);
    if (matches.length === 1 && (kind === "number" || kind === "all")) {
      return describe(request, matches[0].part);
    }
    if (matches.length === 0) throw new ToolError(`No part in the library matches "${wanted}".`);
    // The options of one product are listed in full, as far as is readable.
    const options = kind === "number";
    const choices = options
      ? matches.slice(0, 100).map(({ part }) => ({ number: part.number, name: part.name }))
      : grouped(matches).slice(0, 10);
    const total = options && matches.length > 100 ? ` (the first 100 of ${matches.length})` : "";
    throw new ToolError(
      `"${wanted}" does not identify one part. Call get_part with one of these numbers${total}: ${JSON.stringify(choices)}`,
    );
  }

  return null;
}
