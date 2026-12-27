import "server-only";

import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { signInHeader, whoConnected } from "@/lib/auth/connected-apps";

const LINK_SECONDS = 30 * 60;

/** The optional shared key, for a Claude that can't sign in. Null when none is set: then signing in is the only way. */
function sharedKey(): string | null {
  const key = process.env.PARTS_KEY ?? "";
  return key.length >= 32 ? key : null;
}

/**
 * Signs download links. On the live site it is derived from the storage secret, so links survive a restart.
 * Without storage it is made up at each start, so a restart only means asking for the part again.
 * It is kept on globalThis because each address may load its own copy of this file.
 */
const shared = globalThis as { partsLinkSeed?: Buffer };
const linkSecret = createHmac(
  "sha256",
  process.env.AWS_SECRET_ACCESS_KEY || (shared.partsLinkSeed ??= randomBytes(32)),
)
  .update("parts-links")
  .digest();

function same(a: string, b: string): boolean {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(a), hash(b));
}

export type Refusal = { status: number; message: string; headers?: HeadersInit };

/**
 * Null when Claude may use the library: a member connected it, or it has the shared key, as
 * "Authorization: Bearer <key>" or as the last part of the address.
 */
export async function refusal(request: Request, keyInPath?: string): Promise<Refusal | null> {
  const key = sharedKey();
  if (keyInPath !== undefined)
    return key && same(keyInPath, key) ? null : { status: 401, message: "Not allowed: wrong key." };

  const token = /^Bearer (.+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
  if (token && key && same(token, key)) return null;

  const who = token ? await whoConnected(token) : "refused";
  if (typeof who !== "string") return null;
  if (who === "not-member")
    return { status: 403, message: "Not allowed: this account isn't approved on BearParts." };
  if (who === "unknown")
    return { status: 503, message: "Accounts can't be checked right now. Try again in a minute." };
  return {
    status: 401,
    message: "Sign in first.",
    headers: { "WWW-Authenticate": await signInHeader("/apps/parts/mcp", token !== undefined) },
  };
}

function sign(file: string, expires: number): string {
  return createHmac("sha256", linkSecret).update(`parts-file\n${file}\n${expires}`).digest("base64url");
}

/** A download link that works without signing in, for one file, for 30 minutes. */
export function fileLink(request: Request, file: string): string {
  const expires = Math.floor(Date.now() / 1000) + LINK_SECONDS;
  const url = new URL(request.url);
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? url.host;
  const protocol = request.headers.get("x-forwarded-proto") ?? url.protocol.replace(":", "");
  return `${protocol}://${host}/apps/parts/files/${encodeURIComponent(file)}?expires=${expires}&signature=${sign(file, expires)}`;
}

export function isLinkValid(file: string, params: URLSearchParams): boolean {
  const expires = Number(params.get("expires"));
  if (!Number.isInteger(expires) || expires < Date.now() / 1000) return false;
  return same(params.get("signature") ?? "", sign(file, expires));
}
