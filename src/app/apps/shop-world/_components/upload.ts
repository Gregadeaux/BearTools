import { LIMITS } from "../_lib/types";

const MOST_PIXELS = 1600;
/** What to try when a photo is still too heavy: smaller each time. */
const TRIES = [
  { size: 1, quality: 0.85 },
  { size: 0.8, quality: 0.75 },
  { size: 0.6, quality: 0.7 },
];

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number) =>
  new Promise<Blob>((done, fail) =>
    canvas.toBlob((blob) => (blob ? done(blob) : fail(new Error("No picture"))), type, quality),
  );

/** Safari can't write WebP and hands back a PNG instead, which is far too heavy for a photo. */
async function toSmallBlob(canvas: HTMLCanvasElement, quality: number) {
  const webp = await toBlob(canvas, "image/webp", quality);
  return webp.type === "image/webp" ? webp : toBlob(canvas, "image/jpeg", quality);
}

/**
 * A photo small enough to share, at most 1600 pixels a side.
 * Drawing it again also leaves behind where and when it was taken.
 */
export async function shrinkPicture(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  try {
    const fit = Math.min(1, MOST_PIXELS / Math.max(bitmap.width, bitmap.height));
    let blob: Blob | null = null;
    for (const { size, quality } of TRIES) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * fit * size));
      canvas.height = Math.max(1, Math.round(bitmap.height * fit * size));
      const pen = canvas.getContext("2d");
      if (!pen) throw new Error("No canvas");
      pen.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      blob = await toSmallBlob(canvas, quality);
      if (blob.size <= LIMITS.pictureBytes) return blob;
    }
    throw new Error("Too heavy");
  } finally {
    bitmap.close();
  }
}

/** How the files of pictures begin, in the letters those bytes stand for. */
const PICTURE_STARTS = [/^\xff\xd8\xff/, /^\x89PNG/, /^GIF8/, /^RIFF[^]{4}WEBP/, /^[^]{4}ftyp/, /^BM/, /^II\*|^MM\0/, /<svg/];

/** Whether this is a picture at all, whatever its name says. */
export async function isPicture(file: Blob): Promise<boolean> {
  const bytes = new Uint8Array(await file.slice(0, 400).arrayBuffer());
  const start = String.fromCharCode(...bytes);
  return PICTURE_STARTS.some((one) => one.test(start));
}

/** A drawing keeps its sharp lines as a PNG. On top of a photo that would be heavy, so then it is packed like a photo. */
export const packDrawing = (canvas: HTMLCanvasElement, hasPhoto: boolean) =>
  hasPhoto ? toSmallBlob(canvas, 0.9) : toBlob(canvas, "image/png");

/** Sends a picture and says how far along it is, from 0 to 1. fetch can't do that yet. */
export const uploadPicture = (picture: Blob, onProgress: (part: number) => void) =>
  new Promise<{ file: string } | { error: string }>((done) => {
    const request = new XMLHttpRequest();
    const fail = (error = "The picture didn’t get through. Check your connection and try again.") =>
      done({ error });
    request.open("POST", "/apps/shop-world/pictures");
    request.setRequestHeader("Content-Type", picture.type);
    request.responseType = "json";
    request.upload.onprogress = ({ loaded, total }) => onProgress(total ? loaded / total : 0);
    request.onload = () => {
      const answer = request.response as { file?: string; error?: string } | null;
      if (request.status === 200 && answer?.file) done({ file: answer.file });
      else fail(answer?.error);
    };
    request.onerror = () => fail();
    request.ontimeout = () => fail();
    request.timeout = 120_000;
    request.send(picture);
  });
