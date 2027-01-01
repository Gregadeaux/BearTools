import "server-only";
import { getAuthClient } from "@/lib/auth/server";
import type { CutRef } from "./cut-link";

/*
 * Asks BearParts, our other site, for the parts of a cut list. Both sites share
 * their accounts, so BearParts accepts the person's own sign-in. Its side of this
 * is src/app/api/cut-list/route.ts in the BearParts repository.
 */
const BEARPARTS_URL = process.env.BEARPARTS_URL ?? "https://bearparts.fly.dev";

export type CutListPart = {
  name: string;
  quantity: number;
  fileType: "dxf" | "step";
  /** What the person chose in BearParts. "unknown" when the file should decide. */
  units: "in" | "mm" | "unknown";
  material: string | null;
  thicknessIn: number | null;
  /** The part's page in BearParts. */
  page: string;
  /** Where the browser gets the file. Works for an hour. */
  fileUrl: string;
};

export type CutListAnswer = { ok: true; parts: CutListPart[]; missing: number } | { ok: false; error: string };

const problem = (error: string): CutListAnswer => ({ ok: false, error });

export async function fetchCutList(wanted: CutRef[]): Promise<CutListAnswer> {
  const { data } = await (await getAuthClient()).auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    return problem(
      "Sign in to open parts from BearParts. A site started with npm run dev has no sign-in, so it can't.",
    );
  }
  const url = new URL("/api/cut-list", BEARPARTS_URL);
  url.searchParams.set("refs", wanted.map(({ ref }) => ref).join("."));
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      // The token is for BearParts only, so never follow it elsewhere.
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    body = await response.json().catch(() => null);
  } catch {
    return problem("BearParts didn't answer. Reload the page to try again.");
  }
  if (response.status === 401) return problem("BearParts didn't accept your sign-in. Reload the page and try again.");
  const list = (body as { parts?: unknown } | null)?.parts;
  if (!response.ok || !Array.isArray(list)) {
    console.error(`BearParts cut list: ${response.status}`, body);
    return problem(`BearParts couldn't send the parts (error ${response.status}). Try again in a minute.`);
  }

  const quantities = new Map(wanted.map(({ ref, quantity }) => [ref, quantity]));
  const parts = list.flatMap((one: Record<string, unknown>): CutListPart[] => {
    const quantity = quantities.get(String(one.ref));
    const { name, fileType, units, material, thicknessIn, path, fileUrl } = one;
    if (!quantity || typeof name !== "string" || typeof path !== "string" || typeof fileUrl !== "string") return [];
    if (fileType !== "dxf" && fileType !== "step") return [];
    return [{
      name,
      quantity,
      fileType,
      units: units === "in" || units === "mm" ? units : "unknown",
      material: typeof material === "string" ? material : null,
      thicknessIn: typeof thicknessIn === "number" ? thicknessIn : null,
      page: new URL(path, BEARPARTS_URL).href,
      fileUrl,
    }];
  });
  return { ok: true, parts, missing: wanted.length - parts.length };
}
