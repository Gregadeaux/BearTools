"use server";

import { requireMember } from "@/lib/auth/server";
import {
  BearPartsError,
  importPart,
  listSubsystems,
  MAX_FILE_BYTES,
  type Sent,
  type Subsystem,
} from "./_lib/bearparts";
import { buildFile } from "./_lib/files";
import { checkSpacer, hasError, isObject, isSize, MAX_QUANTITY, readSpacer } from "./_lib/spacer";
import type { Placed } from "./_lib/stl";

// Any member can call these with any data, so the input is checked again here.

type Answer<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_PARTS = 2000;
const MAX_THUMB_BYTES = 500_000;

async function answer<T>(work: () => Promise<T>): Promise<Answer<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof BearPartsError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Parts travel as sizes, not as a file: files are larger than a server action accepts. */
function readParts(text: string): Placed[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || !Array.isArray(data.spacers) || !Array.isArray(data.places)) return null;
  if (!data.places.length || data.places.length > MAX_PARTS || data.spacers.length > MAX_PARTS) return null;
  const spacers = data.spacers.map(readSpacer);
  if (spacers.some((spacer) => !spacer || hasError(checkSpacer(spacer, "mm")))) return null;
  const parts = data.places.flatMap((place: unknown): Placed[] => {
    if (!Array.isArray(place)) return [];
    const [index, x, y] = place;
    const spacer = spacers[index];
    return spacer && isSize(x) && isSize(y) ? [{ spacer, x, y }] : [];
  });
  return parts.length === data.places.length ? parts : null;
}

export async function getSubsystems(): Promise<Answer<Subsystem[]>> {
  await requireMember();
  return answer(listSubsystems);
}

export async function sendToBearParts(form: FormData): Promise<Answer<Sent>> {
  await requireMember();
  const text = (key: string, max: number) =>
    String(form.get(key) ?? "").trim().slice(0, max);

  const name = text("name", 120);
  if (!name) return { ok: false, error: "Give the part a name." };
  const parts = readParts(String(form.get("parts") ?? ""));
  if (!parts) return { ok: false, error: "These sizes can't be made. Check the spacer and try again." };
  const format = form.get("format") === "step" ? "step" : "stl";

  const file = buildFile(parts, "spacers", format);
  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `This file is ${Math.ceil(file.size / 1_000_000)} MB and BearParts takes up to 9 MB. Try the other file type, or put fewer parts on the plate.`,
    };
  }

  const out = new FormData();
  out.set("file", file, `spacers.${format}`);
  out.set("name", name);
  out.set("note", text("note", 2000));
  const folderId = text("folderId", 60);
  if (folderId) out.set("folderId", folderId);
  const thumb = form.get("thumb");
  if (thumb instanceof File && thumb.type === "image/png" && thumb.size <= MAX_THUMB_BYTES) {
    out.set("thumb", thumb, "thumb.png");
  }
  if (form.get("queue") === "1") {
    const quantity = Math.round(Number(form.get("quantity")));
    if (!(quantity >= 1 && quantity <= MAX_QUANTITY)) {
      return { ok: false, error: `Enter a quantity from 1 to ${MAX_QUANTITY}.` };
    }
    out.set("queue", "1");
    out.set("quantity", String(quantity));
    out.set("material", text("material", 60));
    // BearParts would send a STEP file to the CNC.
    out.set("method", "print");
  }
  return answer(() => importPart(out));
}
