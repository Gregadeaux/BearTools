import "server-only";

import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { same } from "./access";

const COOKIE = "parts_reviewer";
const PATH = "/apps/parts";
const DAYS = 7;

type Reviewer = { name: string; key: string };

/**
 * The mentors who may approve advice, from PARTS_REVIEWERS: "Ada=<key>,Grace=<key>".
 * Each has their own key, so an approval carries the right name and one person can be
 * removed. PARTS_KEY never counts: Claude holds it, and Claude must not approve advice.
 */
function reviewers(): Reviewer[] {
  return (process.env.PARTS_REVIEWERS ?? "")
    .split(",")
    .map((entry) => {
      const at = entry.indexOf("=");
      return { name: entry.slice(0, Math.max(at, 0)).trim(), key: entry.slice(at + 1).trim() };
    })
    .filter(({ name, key }) => name && key.length >= 32 && key !== process.env.PARTS_KEY);
}

export const isReviewSetUp = () => reviewers().length > 0;

const sign = ({ name, key }: Reviewer, expires: number) =>
  createHmac("sha256", key).update(`parts-reviewer\n${name}\n${expires}`).digest("base64url");

/** Starts a session for whoever holds this key. False when nobody does. */
export async function startSession(key: string): Promise<boolean> {
  const reviewer = reviewers().find((one) => same(one.key, key));
  if (!reviewer) return false;
  const expires = Math.floor(Date.now() / 1000) + DAYS * 24 * 60 * 60;
  (await cookies()).set(COOKIE, `${expires}.${sign(reviewer, expires)}`, {
    path: PATH,
    maxAge: DAYS * 24 * 60 * 60,
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  });
  return true;
}

export async function endSession() {
  (await cookies()).delete({ name: COOKIE, path: PATH });
}

/** The signed-in mentor's name. Removing their key signs them out everywhere. */
export async function currentReviewer(): Promise<string | null> {
  const [expires, signature] = (await cookies()).get(COOKIE)?.value.split(".") ?? [];
  if (!signature || !(Number(expires) > Date.now() / 1000)) return null;
  return reviewers().find((one) => same(signature, sign(one, Number(expires))))?.name ?? null;
}
