import "server-only";
import { BearPartsError, importPart, MAX_FILE_BYTES, type Sent } from "./bearparts";
import { buildFile, type PlacedPart } from "./files";
import { hasError, isObject, isSize, MAX_QUANTITY, type PartKind } from "./part";

export type Answer<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_PARTS = 2000;
const MAX_THUMB_BYTES = 500_000;

/** Turns problems a person can act on into an answer. Anything else is still an error. */
export async function answer<T>(work: () => Promise<T>): Promise<Answer<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof BearPartsError) return { ok: false, error: error.message };
    throw error;
  }
}

/** Parts travel as sizes, not as a file: files are larger than a server action accepts. */
function readParts<T>(kind: PartKind<T>, text: string): PlacedPart<T>[] | null {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(data) || !Array.isArray(data.sizes) || !Array.isArray(data.places)) return null;
  if (!data.places.length || data.places.length > MAX_PARTS || data.sizes.length > MAX_PARTS) return null;
  const sizes = data.sizes.map(kind.read);
  if (sizes.some((part) => !part || hasError(kind.check(part, "mm")))) return null;
  const parts = data.places.flatMap((place: unknown): PlacedPart<T>[] => {
    if (!Array.isArray(place)) return [];
    const [index, x, y] = place;
    const part = sizes[index];
    return part && isSize(x) && isSize(y) ? [{ part, x, y }] : [];
  });
  return parts.length === data.places.length ? parts : null;
}

/**
 * Builds the file and sends it to BearParts. Call it from a server action, after
 * `requireMember()`. The form can hold anything, so all of it is checked here.
 */
export async function sendParts<T>(kind: PartKind<T>, form: FormData): Promise<Answer<Sent>> {
  const text = (key: string, max: number) =>
    String(form.get(key) ?? "").trim().slice(0, max);

  const name = text("name", 120);
  if (!name) return { ok: false, error: "Give the part a name." };
  const parts = readParts(kind, String(form.get("parts") ?? ""));
  if (!parts) return { ok: false, error: "These sizes can't be made. Check them and try again." };
  const format = form.get("format") === "step" ? "step" : "stl";

  const file = buildFile(kind, parts, kind.many, format);
  if (file.size > MAX_FILE_BYTES) {
    return {
      ok: false,
      error: `This file is ${Math.ceil(file.size / 1_000_000)} MB and BearParts takes up to 9 MB. Try the other file type, or put fewer parts on the plate.`,
    };
  }

  const out = new FormData();
  out.set("file", file, `${kind.many}.${format}`);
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
