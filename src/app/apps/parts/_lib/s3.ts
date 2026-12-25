import { createHash, createHmac } from "node:crypto";

/**
 * The few requests we need from S3-compatible storage such as Tigris, signed by hand
 * (AWS Signature Version 4) so the site doesn't need Amazon's large package.
 */
export type Bucket = { endpoint: string; region: string; name: string; id: string; secret: string };

/** Uses the settings `fly storage create` adds to the app. Null when they aren't all there. */
export function bucketFromEnv(env: Record<string, string | undefined>): Bucket | null {
  const { AWS_ENDPOINT_URL_S3, AWS_REGION, BUCKET_NAME, AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY } = env;
  if (!AWS_ENDPOINT_URL_S3 || !BUCKET_NAME || !AWS_ACCESS_KEY_ID || !AWS_SECRET_ACCESS_KEY) return null;
  return {
    endpoint: AWS_ENDPOINT_URL_S3.replace(/\/+$/, ""),
    region: AWS_REGION || "auto",
    name: BUCKET_NAME,
    id: AWS_ACCESS_KEY_ID,
    secret: AWS_SECRET_ACCESS_KEY,
  };
}

const sha256 = (data: string | Uint8Array) => createHash("sha256").update(data).digest("hex");
const hmac = (key: string | Buffer, data: string) => createHmac("sha256", key).update(data).digest();
const encode = (text: string) =>
  encodeURIComponent(text).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);

export function s3(
  bucket: Bucket,
  method: "GET" | "HEAD" | "PUT",
  key: string,
  body?: Uint8Array<ArrayBuffer>,
): Promise<Response> {
  const path = `/${[bucket.name, ...key.split("/")].map(encode).join("/")}`;
  const url = new URL(bucket.endpoint + path);
  const time = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const day = time.slice(0, 8);
  const hash = sha256(body ?? "");
  const signed = "host;x-amz-content-sha256;x-amz-date";
  const request = [
    method,
    url.pathname,
    "",
    `host:${url.host}\nx-amz-content-sha256:${hash}\nx-amz-date:${time}\n`,
    signed,
    hash,
  ].join("\n");
  const scope = `${day}/${bucket.region}/s3/aws4_request`;
  const signingKey = [bucket.region, "s3", "aws4_request"].reduce(hmac, hmac(`AWS4${bucket.secret}`, day));
  const signature = hmac(signingKey, `AWS4-HMAC-SHA256\n${time}\n${scope}\n${sha256(request)}`).toString("hex");
  return fetch(url, {
    method,
    body,
    cache: "no-store",
    headers: {
      "x-amz-date": time,
      "x-amz-content-sha256": hash,
      Authorization: `AWS4-HMAC-SHA256 Credential=${bucket.id}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
    },
  });
}
