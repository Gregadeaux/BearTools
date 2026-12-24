import type { Part } from "./types";

/** Words that carry no meaning in a parts search. */
const IGNORED = new Set(
  "a an the of for with and or in inch inches part parts wcp dp id od x by to".split(" "),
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

/** "WCP-0940", "wcp 940" and "0940" all name the same part. */
function sameNumber(part: Part, query: string): boolean {
  const parse = (text: string) => /^([a-z]+)?[\s_-]*0*(\d+)$/i.exec(text.trim());
  const wanted = parse(query);
  const actual = parse(part.number);
  if (!wanted || !actual) return part.number.toLowerCase() === query.trim().toLowerCase();
  return (
    wanted[2] === actual[2] &&
    // Bare digits must be written like a part number, so "60" never means WCP-0060.
    (wanted[1]
      ? wanted[1].toLowerCase() === actual[1]?.toLowerCase()
      : query.trim().length >= 3)
  );
}

export type Match = { part: Part; matched: string[]; missing: string[]; score: number };

export type SearchResult = {
  /** "number": a part number. "all": every word matched. "partial": only some words did. */
  kind: "number" | "all" | "partial" | "none";
  matches: Match[];
};

export function search(parts: Part[], query: string): SearchResult {
  const byNumber = parts.filter((part) => sameNumber(part, query));
  if (byNumber.length > 0) {
    return {
      kind: "number",
      matches: byNumber.map((part) => ({ part, matched: [query], missing: [], score: 1 })),
    };
  }

  // A part number we don't have must not turn into some other part.
  const wanted = [...new Set(words(query))];
  if (/^wcp[\s_-]*\d+$/i.test(query.trim()) || wanted.length === 0) {
    return { kind: "none", matches: [] };
  }

  const matches = parts
    .map((part): Match => {
      const name = new Set(words([part.name, ...part.aliases, part.category].join(" ")));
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
      return { part, matched, missing, score };
    })
    .filter((match) => match.matched.length > 0)
    .sort((a, b) => a.missing.length - b.missing.length || b.score - a.score);

  const all = matches.filter((match) => match.missing.length === 0);
  if (all.length > 0) return { kind: "all", matches: all };
  return { kind: matches.length > 0 ? "partial" : "none", matches };
}
