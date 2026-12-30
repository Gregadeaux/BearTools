import "server-only";
import { publicOrigin } from "@/lib/auth/server";

/** Something a person can fix. Its message is shown to them as it is. */
export class Sorry extends Error {}

// Left-to-right marks and overrides can make text read differently from what was typed, and the rest can't be seen at all.
const INVISIBLE =
  /[\u00ad\u061c\u115f\u1160\u180e\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff9-\ufffb\u{e0000}-\u{e007f}]/gu;
/** More than three accents on one letter is only ever used to scribble over other text. */
const SCRIBBLE = /(\p{M}{3})\p{M}+/gu;

function clean(value: unknown): string {
  if (typeof value !== "string") return "";
  return value
    .slice(0, 20_000)
    .toWellFormed()
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\p{Cc}/gu, (character) => (character === "\n" || character === "\t" ? character : ""))
    .replace(INVISIBLE, "")
    .replace(SCRIBBLE, "$1");
}

const fits = (text: string, max: number, what: string) => {
  if (text.length > max) throw new Sorry(`Keep ${what} to ${max} characters.`);
  return text;
};

/** One line of text, empty when there is none. */
export const line = (value: unknown, max: number, what: string) =>
  fits(clean(value).replace(/\s+/g, " ").trim(), max, what);

/** Text that may have several lines. */
export const paragraph = (value: unknown, max: number, what: string) =>
  fits(clean(value).replace(/\n{3,}/g, "\n\n").trim(), max, what);

/** A person's name from BearParts, which they can change there to anything. */
export const personName = (value: string) =>
  clean(value).replace(/\s+/g, " ").trim().slice(0, 60).toWellFormed() || "Someone";

export const isId = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) > 0;

/** An id from outside, such as one in an address. Null when it isn't one. */
export function readId(value: string | null | undefined): number | null {
  const id = /^\d{1,15}$/.test(value ?? "") ? Number(value) : null;
  return isId(id) ? id : null;
}

export function indexOf(value: unknown, list: readonly unknown[], what: string): number {
  if (Number.isInteger(value) && (value as number) >= 0 && (value as number) < list.length) return value as number;
  throw new Sorry(`Pick ${what} from the list.`);
}

/** A second lock on addresses that change something, next to the SameSite cookie. Programs that aren't a browser send no Origin. */
export async function isFromHere(request: Request): Promise<boolean> {
  const origin = request.headers.get("origin");
  return origin === null || origin === (await publicOrigin());
}
