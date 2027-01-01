"use server";

import { requireMember } from "@/lib/auth/server";
import { fetchCutList, type CutListAnswer } from "./_lib/bearparts";
import { parseCut } from "./_lib/cut-link";

/** The parts behind a link from BearParts, with an address to get each file from. */
export async function loadCutList(cut: string): Promise<CutListAnswer> {
  await requireMember();
  const wanted = parseCut(String(cut));
  if (!wanted.length) return { ok: false, error: "This link has no parts in it. Open it from BearParts again." };
  return fetchCutList(wanted);
}
