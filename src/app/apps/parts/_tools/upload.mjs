// Copies the private parts folder to the storage bucket. Skips files already there.
//   node --env-file=.env.local src/app/apps/parts/_tools/upload.mjs
// catalog.json goes last, so the live catalog never names a file that hasn't arrived.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { setDefaultAutoSelectFamilyAttemptTimeout } from "node:net";
import path from "node:path";
import { bucketFromEnv, s3 } from "../_lib/s3.ts";

// Node gives up on a connection after a quarter of a second by default, too short for a busy home network.
setDefaultAutoSelectFamilyAttemptTimeout(5000);

const bucket = bucketFromEnv(process.env);
if (!bucket) {
  console.error("Set AWS_ENDPOINT_URL_S3, BUCKET_NAME, AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY first.");
  process.exit(1);
}
const root = process.env.PARTS_DIR || "./data/parts";

// Only files the catalog names are sent: planning notes and half-finished imports stay here.
const catalog = JSON.parse(readFileSync(path.join(root, "catalog.json"), "utf8"));
const names = [...new Set(catalog.parts.flatMap((part) => part.files.map(({ file }) => file)))];
const present = new Set(readdirSync(path.join(root, "cad")));
const missing = names.filter((name) => !present.has(name));
if (missing.length > 0) {
  console.error(`Not uploading: these files are in the catalog but not in cad/: ${missing.join(", ")}`);
  process.exit(1);
}

/** Tries again when the connection drops or storage is busy, waiting longer each time. */
async function ask(...request) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await s3(bucket, ...request);
      if (response.status < 500 || attempt === 5) return response;
      await response.arrayBuffer();
    } catch (error) {
      if (attempt === 5) throw error;
    }
    await new Promise((done) => setTimeout(done, 1000 * 2 ** attempt));
  }
}

let sent = 0;
let checked = 0;
async function send(name) {
  const file = path.join(root, "cad", name);
  const head = await ask("HEAD", `parts/cad/${name}`);
  if (!head.ok && head.status !== 404) throw new Error(`Storage answered ${head.status} for ${name}`);
  // The ETag of a file sent in one piece is its MD5, so a changed file is sent again.
  const md5 = createHash("md5").update(readFileSync(file)).digest("hex");
  if (head.headers.get("etag")?.replaceAll('"', "") === md5) return;
  await put(`cad/${name}`, file);
  sent += 1;
}
async function put(name, file) {
  const response = await ask("PUT", `parts/${name}`, new Uint8Array(readFileSync(file)));
  if (!response.ok) throw new Error(`Storage answered ${response.status} for ${name}: ${await response.text()}`);
}

const queue = [...names];
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (queue.length > 0) {
        await send(queue.shift());
        checked += 1;
        if (checked % 25 === 0) console.log(`${checked} of ${names.length}`);
      }
  }),
);
await put("catalog.json", path.join(root, "catalog.json"));
console.log(`Uploaded ${sent} CAD files (${names.length - sent} were already there) and the catalog.`);
