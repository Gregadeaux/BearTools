import type { Result } from "./types";

/** Runs a server action. No connection is an answer too, not a crash. */
export async function ask<T>(action: Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await action;
  } catch {
    return { ok: false, error: "That didn’t reach the shop. Check your connection and try again." };
  }
}
