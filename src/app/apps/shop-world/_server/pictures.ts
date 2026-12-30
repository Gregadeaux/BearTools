import "server-only";
import { createReadStream } from "node:fs";
import { mkdir, open, rename, rm, stat, statfs } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import path from "node:path";
import { and, eq, inArray, isNotNull, lt, ne, notExists } from "drizzle-orm";
import { shopWorldPictures as pictures, shopWorldPieces as pieces } from "../_db/schema";
import { LIMITS } from "../_lib/types";
import { Sorry } from "./check";
import { enter } from "./limits";
import type { Asker } from "./me";
import { readPicture, type PictureType } from "./picture-parts";
import { inTurn, logged, write, type Db } from "./store";

// Drawings and photos are plain files next to the database. The database remembers who sent each one.

const ENDINGS = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
export const FILE_NAME = /^[0-9a-f]{32}\.(png|jpg|webp)$/;

/** A picture bigger than this can freeze a phone, however small its file is. */
const MOST_PIXELS = 40_000_000;
/** The database is on the same disk and must always have room. */
const KEEP_FREE_BYTES = 200_000_000;

function folder(): string {
  return (
    process.env.SHOP_WORLD_DIR ||
    (process.env.NODE_ENV === "production" ? "/data/shop-world" : "./data/shop-world")
  );
}
const filePath = (file: string) => path.join(/* turbopackIgnore: true */ folder(), file);

/** Reads the body and stops as soon as it is too big, whatever the headers promised. */
export async function readBody(request: Request, most: number): Promise<Buffer | null> {
  if (Number(request.headers.get("content-length")) > most) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > most) {
      await reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/** Checks a picture and saves it under a name nobody can guess. */
export async function savePicture(body: Buffer | null): Promise<{ file: string; type: PictureType; bytes: number }> {
  if (!body) throw new Sorry(`That picture is too big. Keep it under ${LIMITS.pictureBytes / 1_000_000} MB.`);
  const found = readPicture(body);
  if (!found) throw new Sorry("Use a PNG, JPEG or WebP picture.");
  if (!found.width || !found.height || found.width * found.height > MOST_PIXELS)
    throw new Sorry("That picture has too many pixels. Make it smaller and try again.");

  const name = `${randomBytes(16).toString("hex")}.${ENDINGS[found.type]}`;
  await mkdir(/* turbopackIgnore: true */ folder(), { recursive: true });
  const disk = await statfs(/* turbopackIgnore: true */ folder());
  if (disk.bavail * disk.bsize < KEEP_FREE_BYTES) {
    console.error("shop-world: the disk is almost full, so pictures are refused");
    throw new Sorry("There is no room for more pictures. Tell a mentor.");
  }
  // Written under another name first, so a half-saved picture is never shown.
  const draft = filePath(`${name}.part`);
  const handle = await open(/* turbopackIgnore: true */ draft, "wx");
  try {
    await handle.writeFile(found.bytes);
    await handle.sync();
  } finally {
    await handle.close();
  }
  await rename(draft, filePath(name));
  return { file: name, type: found.type, bytes: found.bytes.length };
}

export const removePicture = (file: string) => rm(/* turbopackIgnore: true */ filePath(file), { force: true });

/** How many pictures one person can load at the same time, and how many Claudes can. The rest wait for their turn. */
const MOST_AT_ONCE = 12;
const MOST_FOR_CLAUDE = 2;

type Opened = { size: number; stream: ReturnType<typeof createReadStream> };

/**
 * Reads a picture from the disk bit by bit, so even many at once take little memory. Null when it isn't there,
 * "busy" when too many are waiting. It gives up when the reader goes away or takes far too long.
 */
export async function openPicture(file: string, reader: number | "claude", signal: AbortSignal): Promise<Opened | null | "busy"> {
  if (!FILE_NAME.test(file)) return null;
  const found = await stat(/* turbopackIgnore: true */ filePath(file)).catch(() => null);
  if (!found) return null;
  const isClaude = reader === "claude";
  const leave = await enter(`pictures:${reader}`, isClaude ? MOST_FOR_CLAUDE : MOST_AT_ONCE, signal);
  if (!leave) return "busy";
  const stream = createReadStream(/* turbopackIgnore: true */ filePath(file), {
    signal: AbortSignal.any([signal, AbortSignal.timeout(isClaude ? 30_000 : 5 * 60_000)]),
    // Divides by 3, so that each piece can be packed as base64 on its own.
    highWaterMark: 48 * 1024,
  });
  // Without a listener, giving up would count as a crash.
  stream.on("error", () => {});
  stream.on("close", leave);
  return { size: found.size, stream };
}

/** The same as base64, for Claude. */
export async function* asBase64(stream: Opened["stream"]): AsyncGenerator<string> {
  let rest: Buffer = Buffer.alloc(0);
  for await (const piece of stream as AsyncIterable<Buffer>) {
    const bytes = rest.length > 0 ? Buffer.concat([rest, piece]) : piece;
    const whole = bytes.length - (bytes.length % 3);
    rest = bytes.subarray(whole);
    yield bytes.toString("base64", 0, whole);
  }
  yield rest.toString("base64");
}

/** On a card that someone other than its writer hid. Then nobody but leads may see the picture, wherever else it is. */
const hiddenByLead = and(isNotNull(pieces.hiddenAt), ne(pieces.hiddenBy, pieces.createdBy));

/** Which of these pictures leads took away. */
export async function findTakenAway(db: Db, files: string[]): Promise<Set<string>> {
  if (files.length === 0) return new Set();
  const rows = await db
    .selectDistinct({ file: pieces.picture })
    .from(pieces)
    .where(and(isNotNull(pieces.picture), hiddenByLead));
  const taken = new Set(rows.map(({ file }) => file));
  return new Set(files.filter((file) => taken.has(file)));
}

const HOUR_MS = 3_600_000;
const shared = globalThis as { shopWorldCleanedAt?: number };

/** Deletes pictures that never got onto a card within a day. At most once an hour, when someone sends a new one. */
export async function cleanUp(me: Asker): Promise<void> {
  const now = Date.now();
  if (now - (shared.shopWorldCleanedAt ?? 0) < HOUR_MS) return;
  shared.shopWorldCleanedAt = now;
  const files = await inTurn(async (db) => {
    const rows = await db
      .select({ file: pictures.file, sentBy: pictures.createdBy })
      .from(pictures)
      .where(
        and(
          lt(pictures.createdAt, new Date(now - 24 * HOUR_MS)),
          notExists(db.select({ id: pieces.id }).from(pieces).where(eq(pieces.picture, pictures.file))),
        ),
      )
      .limit(500);
    if (rows.length === 0) return [];
    const unused = rows.map(({ file }) => file);
    await write(db, [
      db.delete(pictures).where(inArray(pictures.file, unused)),
      logged(db, me, {
        action: "clean-up", kind: "picture", id: "unused",
        detail: { title: "unused pictures", count: unused.length, files: rows },
      }),
    ]);
    return unused;
  });
  for (const file of files) await removePicture(file);
}
