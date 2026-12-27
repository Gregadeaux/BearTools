import "server-only";

import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { bucketFromEnv, s3 } from "./s3";

export type StoredFile = { size: number; body: ReadableStream<Uint8Array> };

/** The local private folder, used when no bucket is set up. */
function localPath(name: string): string {
  const folder =
    process.env.PARTS_DIR ||
    (process.env.NODE_ENV === "production" ? "/data/parts" : "./data/parts");
  return path.join(/* turbopackIgnore: true */ folder, name);
}

/** Everything of ours in the bucket sits under "parts/", so other apps can share it. */
async function fromBucket(method: "GET" | "HEAD", name: string): Promise<Response | null | undefined> {
  const bucket = bucketFromEnv(process.env);
  if (!bucket) return undefined;
  const response = await s3(bucket, method, `parts/${name}`);
  if (response.ok) return response;
  // Read to the end, not cancelled: cancelling can wait forever under Next's own fetch.
  await response.arrayBuffer();
  if (response.status === 404) return null;
  throw new Error(`Storage answered ${response.status} for ${name}`);
}

/** The size of a stored file in bytes, or null when it isn't there. */
export async function fileSize(name: string): Promise<number | null> {
  const response = await fromBucket("HEAD", name);
  if (response !== undefined) return response && Number(response.headers.get("content-length"));
  const found = await stat(/* turbopackIgnore: true */ localPath(name)).catch(() => null);
  return found && found.size;
}

export async function openFile(name: string): Promise<StoredFile | null> {
  const response = await fromBucket("GET", name);
  if (response !== undefined) {
    if (!response?.body) return null;
    return { size: Number(response.headers.get("content-length")), body: response.body };
  }
  const size = await fileSize(name);
  if (size === null) return null;
  const stream = createReadStream(/* turbopackIgnore: true */ localPath(name));
  return { size, body: Readable.toWeb(stream) as ReadableStream<Uint8Array> };
}
