import "server-only";

import { loadText, type RobotRecord } from "./robot-archive";

export type Page = { page: number; text: string };
export type RobotDocument = { title: string; /** "section": the text has no page breaks, so page numbers are unknown. */ unit: "page" | "section"; pages: Page[] };

const SECTION = 3000;
const OCR = /^OCR\b[^)]*\)\s*/;
const isBlank = (text: string) => text.replace(/\s/g, "").length < 20;
const withoutExtension = (name: string) => name.replace(/\.[a-z0-9]+$/i, "");

/** Splits long text without page breaks at line ends. */
function sections(text: string): string[] {
  const found: string[] = [];
  let current = "";
  for (const line of text.split("\n")) {
    if (current && current.length + line.length > SECTION) {
      found.push(current);
      current = "";
    }
    current += `${line}\n`;
  }
  return [...found, current];
}

/**
 * One text file can hold several documents, each after a line "##### <file name>". A scanned document comes
 * twice: its own nearly empty text, then "##### OCR (...) <file name>" with the same pages read by a computer.
 */
export function splitDocuments(text: string, fileTitle: string): RobotDocument[] {
  const documents = new Map<string, RobotDocument>();
  const pieces = text.replace(/\r/g, "").split(/^##### (.*)$/m);
  // Without a header line, the whole file is one document.
  const entries: [string, string][] = pieces[0].trim() ? [[fileTitle, pieces[0]]] : [];
  for (let i = 1; i < pieces.length; i += 2) entries.push([pieces[i].trim(), pieces[i + 1]]);

  for (const [heading, content] of entries) {
    const title = withoutExtension(heading.replace(OCR, ""));
    const paged = content.includes("\f");
    // Every page ends in a page break, so what follows the last one is not a page.
    const parts = paged ? content.split("\f") : sections(content);
    if (paged && isBlank(parts[parts.length - 1])) parts.pop();
    const pages = parts.map((part, i) => ({ page: i + 1, text: part.replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n\n").trim() }));
    const earlier = documents.get(title);
    if (!earlier) documents.set(title, { title, unit: paged ? "page" : "section", pages });
    else if (OCR.test(heading) && paged) {
      // The computer's reading only fills pages that had no text of their own.
      for (const page of pages) {
        const own = earlier.pages.find((p) => p.page === page.page);
        if (!own) earlier.pages.push(page);
        else if (isBlank(own.text)) own.text = page.text;
      }
      earlier.unit = "page";
    } else if (OCR.test(heading)) documents.set(`${title} (OCR)`, { title: `${title} (OCR)`, unit: "section", pages });
  }
  return [...documents.values()].filter((document) => document.pages.some((page) => !isBlank(page.text)));
}

/** Every document of a robot whose text the archive has. */
export async function loadDocuments(robot: RobotRecord): Promise<RobotDocument[]> {
  const own = (robot.binder?.files ?? []).map(({ path }) => withoutExtension(path.split("/").pop() ?? ""));
  const names = [...new Set(["binder", ...own])];
  const texts = await Promise.all(names.map((name) => loadText(robot.id, `${name}.txt`)));
  return texts.flatMap((text, i) => (text ? splitDocuments(text, names[i]) : []));
}
