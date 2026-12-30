import "server-only";

// Reads just enough of a picture to know what it is and how big, and copies only the parts that draw it.
// What says where and when it was taken, comments, hidden thumbnails and anything glued to the end stay behind.

export type PictureType = "image/png" | "image/jpeg" | "image/webp";
export type Found = { type: PictureType; width: number; height: number; bytes: Buffer };

/** Real pictures have far fewer. A file made of millions of tiny parts would only cost memory and time. */
const MOST_PARTS = 500;
/** PNGs may cut the picture itself into many small parts. */
const MOST_PNG_PARTS = 5000;

/** Remembers which stretches of a file to keep. Neighbors become one, so it stays short. */
function keeper(bytes: Buffer) {
  const kept: [start: number, end: number][] = [];
  return {
    keep(start: number, end: number) {
      const last = kept.at(-1);
      if (last?.[1] === start) last[1] = end;
      else kept.push([start, end]);
    },
    copy: () => Buffer.concat(kept.map(([start, end]) => bytes.subarray(start, end))),
  };
}

const PNG_START = Buffer.from("89504e470d0a1a0a", "hex");
const PNG_PARTS = new Set(["IHDR", "PLTE", "IDAT", "IEND", "tRNS", "cHRM", "gAMA", "iCCP", "sBIT", "sRGB", "cICP", "pHYs"]);

function readPng(bytes: Buffer): Found | null {
  if (bytes.toString("latin1", 12, 16) !== "IHDR" || bytes.readUInt32BE(8) !== 13) return null;
  const { keep, copy } = keeper(bytes);
  keep(0, 8);
  let hasImage = false;
  for (let at = 8, count = 0; at + 12 <= bytes.length && count < MOST_PNG_PARTS; count += 1) {
    const type = bytes.toString("latin1", at + 4, at + 8);
    const end = at + 12 + bytes.readUInt32BE(at);
    if (end > bytes.length || (type === "IHDR" && at !== 8)) return null;
    if (PNG_PARTS.has(type)) keep(at, end);
    if (type === "IDAT") hasImage = true;
    if (type === "IEND")
      return hasImage
        ? { type: "image/png", width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20), bytes: copy() }
        : null;
    at = end;
  }
  return null;
}

/** Where the next marker is, past the picture data of a JPEG. In that data, 0xff 0x00 is a plain 0xff. */
function afterScan(bytes: Buffer, start: number): number {
  for (let at = start; ; at += 2) {
    at = bytes.indexOf(0xff, at);
    if (at < 0 || at + 1 >= bytes.length) return bytes.length;
    const next = bytes[at + 1];
    if (next !== 0 && !(next >= 0xd0 && next <= 0xd7)) return at;
  }
}

function isPartOfJpeg(bytes: Buffer, at: number, marker: number): boolean {
  // Of the parts that apps may add, only these change how it looks: JFIF, the color profile, and Adobe's color mark.
  if (marker >= 0xe0 && marker <= 0xef)
    return marker === 0xe0 || marker === 0xee || (marker === 0xe2 && bytes.toString("latin1", at + 4, at + 15) === "ICC_PROFILE");
  return marker !== 0xfe;
}

function readJpeg(bytes: Buffer): Found | null {
  const { keep, copy } = keeper(bytes);
  keep(0, 2);
  let size: { width: number; height: number } | null = null;
  let hasImage = false;
  for (let at = 2, count = 0; at + 2 <= bytes.length && count < MOST_PARTS; ) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) {
      // Padding.
      at += 1;
      continue;
    }
    count += 1;
    if (marker === 0xd9) {
      keep(at, at + 2);
      return size && hasImage ? { type: "image/jpeg", ...size, bytes: copy() } : null;
    }
    if (at + 4 > bytes.length) return null;
    const length = bytes.readUInt16BE(at + 2);
    let end = at + 2 + length;
    if (length < 2 || end > bytes.length) return null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (length < 7 || size) return null;
      size = { height: bytes.readUInt16BE(at + 5), width: bytes.readUInt16BE(at + 7) };
    }
    if (marker === 0xda) {
      hasImage = true;
      end = afterScan(bytes, end);
    }
    if (isPartOfJpeg(bytes, at, marker)) keep(at, end);
    at = end;
  }
  return null;
}

const WEBP_PARTS = new Set(["VP8X", "VP8 ", "VP8L", "ALPH", "ICCP"]);
/** In the first part of a WebP: has a color profile, has transparency. The others announce what isn't copied. */
const WEBP_FLAGS = 0x20 | 0x10;

function readWebp(given: Buffer): Found | null {
  // Copied, because the header has to change.
  const bytes = Buffer.from(given);
  const { keep, copy } = keeper(bytes);
  keep(0, 12);
  let width = 0;
  let height = 0;
  const isAtLeast = (w: number, h: number) => {
    width = Math.max(width, w);
    height = Math.max(height, h);
  };
  let images = 0;
  for (let at = 12, count = 0; at + 8 <= bytes.length; count += 1) {
    if (count >= MOST_PARTS) return null;
    const type = bytes.toString("latin1", at, at + 4);
    const size = bytes.readUInt32LE(at + 4);
    const data = at + 8;
    if (data + size > bytes.length) break;
    const end = Math.min(bytes.length, data + size + (size % 2));
    // Moving pictures are refused: they distract, and can flash.
    if (type === "ANIM" || type === "ANMF") return null;
    if (type === "VP8X") {
      if (size < 10) return null;
      bytes[data] &= WEBP_FLAGS;
      isAtLeast(1 + bytes.readUIntLE(data + 4, 3), 1 + bytes.readUIntLE(data + 7, 3));
    }
    if (type === "VP8L") {
      if (size < 5) return null;
      const bits = bytes.readUInt32LE(data + 1);
      isAtLeast(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
      images += 1;
    }
    if (type === "VP8 ") {
      if (size < 10) return null;
      isAtLeast(bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff);
      images += 1;
    }
    if (WEBP_PARTS.has(type)) keep(at, end);
    at = end;
  }
  if (images !== 1) return null;
  const copied = copy();
  copied.writeUInt32LE(copied.length - 8, 4);
  return { type: "image/webp", width, height, bytes: copied };
}

/** Decides by the file's own first bytes what it is. What the browser calls it proves nothing. Null when it can't be used. */
export function readPicture(bytes: Buffer): Found | null {
  if (bytes.length < 40) return null;
  if (bytes.subarray(0, 8).equals(PNG_START)) return readPng(bytes);
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return readJpeg(bytes);
  if (bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 12) === "WEBP") return readWebp(bytes);
  return null;
}
