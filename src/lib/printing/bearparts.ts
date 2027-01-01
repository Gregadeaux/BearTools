import "server-only";
import { getAuthClient } from "@/lib/auth/server";

/*
 * Sends files to BearParts, our other site, through the same addresses its
 * Onshape panel uses (src/app/api/onshape in the BearParts repository). Both
 * sites share their accounts, so BearParts accepts the person's own sign-in and
 * records the part under their name.
 */
const BEARPARTS_URL = process.env.BEARPARTS_URL ?? "https://bearparts.fly.dev";

/** BearParts cuts off requests over 10 MB. This leaves room for the rest of the form. */
export const MAX_FILE_BYTES = 9_000_000;

export type Subsystem = { id: string; label: string; folderId: string };
export type Sent = { url: string; queued: boolean };

/** A problem worth showing to the person, in words they can use. */
export class BearPartsError extends Error {}

async function ask(path: string, seconds: number, init: RequestInit, late: string) {
  const { data } = await (await getAuthClient()).auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new BearPartsError(
      "Sign in to send parts to BearParts. A site started with npm run dev has no sign-in, so it can't.",
    );
  }
  let response: Response;
  let body: unknown;
  try {
    response = await fetch(new URL(path, BEARPARTS_URL), {
      ...init,
      headers: { Authorization: `Bearer ${token}` },
      // The token is for BearParts only, so never follow it elsewhere.
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(seconds * 1000),
    });
    body = await response.json().catch(() => null);
  } catch {
    throw new BearPartsError(late);
  }
  const answer = (body ?? {}) as Record<string, unknown>;
  if (response.status === 401) {
    throw new BearPartsError("BearParts didn't accept your sign-in. Reload the page and try again.");
  }
  if (!response.ok) {
    console.error(`BearParts ${path}: ${response.status}`, answer.error);
    throw new BearPartsError(`BearParts couldn't do that (error ${response.status}). Try again in a minute.`);
  }
  return answer;
}

export async function listSubsystems(): Promise<Subsystem[]> {
  const answer = await ask(
    "/api/onshape/subsystems",
    20,
    {},
    "BearParts didn't answer, so its subsystems can't be listed.",
  );
  const list = Array.isArray(answer.subsystems) ? answer.subsystems : [];
  return list.flatMap((one: Record<string, unknown>) =>
    typeof one.id === "string" && typeof one.name === "string" && typeof one.folderId === "string"
      ? [
          {
            id: one.id,
            folderId: one.folderId,
            label: typeof one.projectName === "string" ? `${one.name} (${one.projectName})` : one.name,
          },
        ]
      : [],
  );
}

export async function importPart(form: FormData): Promise<Sent> {
  const answer = await ask(
    "/api/onshape/import",
    60,
    { method: "POST", body: form },
    "BearParts didn't answer. The part may still have arrived, so check its library before sending it again.",
  );
  if (typeof answer.libraryPartId !== "string") {
    throw new BearPartsError("BearParts gave an unexpected answer. Check its library before sending again.");
  }
  return {
    url: new URL(`/library/parts/${encodeURIComponent(answer.libraryPartId)}`, BEARPARTS_URL).href,
    queued: typeof answer.queuedPartId === "string",
  };
}
