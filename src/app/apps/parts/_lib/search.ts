import type { Part } from "./types";
import { VENDORS } from "./vendors";

/** Words that carry no meaning in a parts search. */
const IGNORED = new Set(
  "a an the of for with and or in inch inches part parts dp id od x by to".split(" "),
);
const SAME: Record<string, string> = {
  dia: "diameter",
  tooth: "t",
  teeth: "t",
  flange: "flanged",
  aluminium: "aluminum",
};

/**
 * Turns text into comparable words. Sizes become plain decimals, so 1-1/8", 1 1/8 and
 * 1.125 are the same word, and "60 tooth" is the same as "60t".
 */
export function words(text: string): string[] {
  const decimal = (value: number) => ` ${Number(value.toFixed(4))} `;
  return text
    .toLowerCase()
    .replace(/[″”“"]/g, " ")
    .replace(/(\d)\s*in(?:ch|ches)?\b/g, "$1 ")
    .replace(/(\d)[\s-]*(?:°|deg(?:rees?)?\b)/g, "$1deg ")
    .replace(/(\d+)(?:\s+|\s*-\s*)(\d+)\/(\d+)/g, (_, whole, top, bottom) =>
      decimal(Number(whole) + Number(top) / Number(bottom)),
    )
    .replace(/(\d+)\/(\d+)/g, (_, top, bottom) => decimal(Number(top) / Number(bottom)))
    .replace(/(\d+)[\s-]*(?:teeth|tooth)\b/g, "$1t")
    .replace(/(\d)\s+mm\b/g, "$1mm")
    .replace(/(\d+)\s*dp\b/g, "$1dp")
    .replace(/(?<![\w.])\d*\.\d+(?![\w.])/g, (number) => String(Number(number)))
    .split(/[^a-z0-9.]+/)
    .map((word) => word.replace(/^\.+|\.+$/g, ""))
    .map((word) => SAME[word] ?? word)
    .map((word) => (/^[a-z]{4,}s$/.test(word) && !word.endsWith("ss") ? word.slice(0, -1) : word))
    .filter((word) => word && !IGNORED.has(word));
}

const PREFIXES = VENDORS.map((vendor) => vendor.prefix).join("|");
/** A part number inside a longer request, such as "the REV-21-1650 motor". Packs end in "-PK4", refurbished parts in "-RFB". */
const NUMBER_INSIDE = new RegExp(`(?<![\\w-])(?:${PREFIXES})-\\d[\\da-z]*(?:[-_](?:\\d|pk?\\d|rfb)[\\da-z]*)*(?![\\w-])`, "gi");
/** A request that is only a part number, however it is spaced: "wcp 940", "rev 21 1650". */
const NUMBER_ONLY = new RegExp(`^(?:${PREFIXES})(?:[\\s_-]*\\d+)+[a-z]?$`, "i");

/** One spelling for a part number: no separators or leading zeros. "WCP-0940" is "wcp 940". */
export function plainNumber(text: string): string {
  return (text.toLowerCase().match(/[a-z]+|\d+/g) ?? [])
    .map((piece) => piece.replace(/^0+(?=\d)/, ""))
    .join(" ");
}

/** Part numbers in the request, or null when it is a description. */
function numbersIn(query: string): string[] | null {
  const inside = query.match(NUMBER_INSIDE);
  if (inside) return inside;
  // "rev 550" is how people say NEO 550, so a spaced number needs at least 4 digits.
  const digits = query.replace(/\D/g, "").length;
  if (NUMBER_ONLY.test(query) && (digits >= 4 || /^[a-z]+[_-]?\d/i.test(query))) return [query];
  return null;
}

export type Match = { part: Part; matched: string[]; missing: string[]; score: number };

export type SearchResult = {
  /** "number": a part number. "all": every word matched. "partial": only some words did. */
  kind: "number" | "all" | "partial" | "none";
  matches: Match[];
};

export function search(parts: Part[], request: string): SearchResult {
  const query = request.trim();
  const byNumber = (same: (number: string) => boolean): SearchResult => ({
    kind: "number",
    matches: parts
      .filter((part) => [part.number, ...(part.otherNumbers ?? [])].map(plainNumber).some(same))
      .map((part) => ({ part, matched: [query], missing: [], score: 1 })),
  });

  const none: SearchResult = { kind: "none", matches: [] };
  const exact = byNumber((number) => number === plainNumber(query));
  if (exact.matches.length > 0) return exact;
  const numbers = numbersIn(query)?.map(plainNumber);
  if (numbers) {
    // A part number we don't have must not turn into some other part.
    const found = byNumber((number) => numbers.includes(number));
    return found.matches.length > 0 ? found : none;
  }
  // Digits alone ("0940", "21-1650") can name a part from any vendor. Short ones are sizes.
  if (/^\d+(-\d+)*$/.test(query) && query.length >= 3) {
    const wanted = plainNumber(query);
    const found = byNumber((number) => number.replace(/^[a-z]+ /, "") === wanted);
    if (found.matches.length > 0) return found;
  }

  const wanted = [...new Set(words(query))];
  if (wanted.length === 0) return none;

  const matches = parts
    .map((part): Match => {
      const vendor = VENDORS.find(({ name }) => name === part.vendor)?.aliases ?? [];
      const name = new Set(
        // How many come in a pack says nothing about the part's size.
        words([part.name.replace(/\d+[\s-]*pack\b/i, ""), ...part.aliases, part.category, part.vendor, ...vendor].join(" ")),
      );
      const specs = new Set(words(part.specs.map((spec) => spec.value).join(" ")));
      const matched: string[] = [];
      const missing: string[] = [];
      let score = 0;
      for (const word of wanted) {
        const startsName =
          /^[a-z]{3,}$/.test(word) && [...name].some((other) => other.startsWith(word));
        const points = name.has(word) ? 3 : startsName ? 2 : specs.has(word) ? 1 : 0;
        score += points;
        (points > 0 ? matched : missing).push(word);
      }
      // Between equal matches, the plainer name wins: a motor before a bundle with that motor.
      return { part, matched, missing, score: score + 1 / (1 + words(part.name).length) };
    })
    .filter((match) => match.matched.length > 0)
    .sort((a, b) => a.missing.length - b.missing.length || b.score - a.score);

  const all = matches.filter((match) => match.missing.length === 0);
  if (all.length > 0) return { kind: "all", matches: all };
  return { kind: matches.length > 0 ? "partial" : "none", matches };
}
