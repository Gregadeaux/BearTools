import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

const LINK_SECONDS = 30 * 60;

/** The shared key, or null when none is set. Without one the app refuses everything. */
function secret(): string | null {
  const key = process.env.PARTS_KEY ?? "";
  return key.length >= 32 ? key : null;
}

export function same(a: string, b: string): boolean {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}

/** Accepts "Authorization: Bearer <key>", or the key as the last part of the address. */
export function isAllowed(request: Request, keyInPath?: string): boolean {
  const key = secret();
  if (!key) return false;
  const given =
    keyInPath ?? /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  return given !== undefined && same(given, key);
}

function sign(key: string, file: string, expires: number): string {
  return createHmac("sha256", key).update(`parts-file\n${file}\n${expires}`).digest("base64url");
}

/** A download link that works without the key, for one file, for 30 minutes. */
export function fileLink(request: Request, file: string): string {
  const key = secret();
  if (!key) throw new Error("PARTS_KEY is not set");
  const expires = Math.floor(Date.now() / 1000) + LINK_SECONDS;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocol}://${host}/apps/parts/files/${encodeURIComponent(file)}?expires=${expires}&signature=${sign(key, file, expires)}`;
}

export function isLinkValid(file: string, params: URLSearchParams): boolean {
  const key = secret();
  const expires = Number(params.get("expires"));
  if (!key || !Number.isInteger(expires) || expires < Date.now() / 1000) return false;
  return same(params.get("signature") ?? "", sign(key, file, expires));
}
