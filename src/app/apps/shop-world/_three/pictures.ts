// Flat pictures in the 3D world: signs, labels and the front of every card, drawn on a canvas.
import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { NOTE_COLORS, type Piece } from "../_lib/types";
import { drawBlock } from "./blocks";
import { font, INK } from "./kit";

export type Pen = CanvasRenderingContext2D;
export type Draw = (pen: Pen, width: number, height: number) => void;
export type Picture = Mesh<PlaneGeometry, MeshBasicMaterial> & {
  redraw(draw: Draw): void;
  /** Turns into a tiny piece of plain paper that takes no memory, until it is drawn again. */
  empty(): void;
};

/** Soft gray for the smaller lines of text. */
export const SOFT = "#444840";
export const PAPER = "#fbf6ea";
const VOTE_COLORS = ["#2459aa", "#ffc548", "#e4572e"] as const;

/** A picture `width` by `height` in the world, on a canvas `pixels` wide. Without `draw` it starts out empty. */
export function picture(width: number, height: number, pixels: number, draw?: Draw): Picture {
  const canvas = document.createElement("canvas");
  const pen = canvas.getContext("2d");
  const texture = new CanvasTexture(canvas);
  texture.anisotropy = 8;
  const mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: texture, transparent: true }));
  const resize = (across: number, down: number) => {
    if (canvas.width === across && canvas.height === down) return;
    canvas.width = across;
    canvas.height = down;
    // The graphics card made room for the old size.
    texture.dispose();
  };
  const redraw = (next: Draw) => {
    if (!pen) return;
    resize(pixels, Math.round((pixels * height) / width));
    pen.save();
    pen.clearRect(0, 0, canvas.width, canvas.height);
    next(pen, canvas.width, canvas.height);
    pen.restore();
    texture.needsUpdate = true;
  };
  const empty = () => {
    if (!pen) return;
    resize(4, 4);
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, 4, 4);
    texture.needsUpdate = true;
  };
  if (draw) redraw(draw);
  else empty();
  return Object.assign(mesh, { redraw, empty });
}

/** Cuts a text so it fits, with an ellipsis. */
export function cut(pen: Pen, text: string, width: number): string {
  if (pen.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && pen.measureText(`${text.slice(0, end).trimEnd()}…`).width > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Sets the biggest font from `size` down to `least` that fits the text on one line, and gives the text, cut if it must be. */
export function fit(pen: Pen, text: string, width: number, size: number, weight: number, least = size * 0.6): string {
  let now = size;
  pen.font = font(weight, now);
  while (now > least && pen.measureText(text).width > width) {
    now = Math.max(least, now * 0.95);
    pen.font = font(weight, now);
  }
  return cut(pen, text, width);
}

/** Breaks a text into at most `most` lines in the current font. */
export function lines(pen: Pen, text: string, width: number, most: number): string[] {
  const all: string[] = [];
  let line = "";
  const words = text.split(/\s+/).filter(Boolean);
  for (const word of words) {
    const longer = line ? `${line} ${word}` : word;
    if (line && pen.measureText(longer).width > width) {
      all.push(line);
      line = word;
    } else line = longer;
    if (all.length > most) break;
  }
  if (line) all.push(line);
  const shown = all.slice(0, most);
  if (all.length > most) shown[most - 1] = `${shown[most - 1]}${/…$/.test(shown[most - 1]) ? "" : "…"}`;
  return shown.map((one) => cut(pen, one, width));
}

function paragraph(pen: Pen, text: string, x: number, y: number, width: number, step: number, most: number) {
  lines(pen, text, width, most).forEach((line, i) => pen.fillText(line, x, y + i * step));
}

/** Photos are kept no bigger than the biggest card. */
const PHOTO_SIZE = 768;
/** Only the last few are kept, for cards that are drawn again. The browser still has the files of the others. */
const PHOTOS_KEPT = 24;

function shrink(image: HTMLImageElement): HTMLCanvasElement | null {
  const { naturalWidth: width, naturalHeight: height } = image;
  const small = document.createElement("canvas");
  const pen = small.getContext("2d");
  if (!width || !height || !pen) return null;
  const scale = Math.min(1, PHOTO_SIZE / Math.max(width, height));
  small.width = Math.max(1, Math.round(width * scale));
  small.height = Math.max(1, Math.round(height * scale));
  pen.imageSmoothingQuality = "high";
  pen.drawImage(image, 0, 0, small.width, small.height);
  return small;
}

/** The pictures people uploaded. They load when a card needs them. Dispose of this when its shop closes. */
export class Photos {
  /** The one used last is at the end. */
  private photos = new Map<string, HTMLCanvasElement>();
  private broken = new Set<string>();
  private waiting = new Map<string, Set<() => void>>();
  private stopped = false;

  /** `changed` is called after cards were drawn again. */
  constructor(private changed: () => void) {}

  /** The picture if it is here. Otherwise it starts loading, and `ready` is called when it comes in. */
  get(url: string, ready: () => void): HTMLCanvasElement | null {
    const had = this.photos.get(url);
    if (had) {
      this.photos.delete(url);
      this.photos.set(url, had);
      return had;
    }
    if (this.stopped || this.broken.has(url)) return null;
    const waiting = this.waiting.get(url);
    if (waiting) waiting.add(ready);
    else {
      this.waiting.set(url, new Set([ready]));
      void this.load(url);
    }
    return null;
  }

  private async load(url: string) {
    const image = new Image();
    image.decoding = "async";
    image.src = url;
    const photo = await image.decode().then(() => shrink(image), () => null);
    if (this.stopped) return;
    if (photo) this.photos.set(url, photo);
    else this.broken.add(url);
    const calls = this.waiting.get(url);
    this.waiting.delete(url);
    if (photo) calls?.forEach((call) => call());
    this.changed();
    for (const old of [...this.photos.keys()].slice(0, -PHOTOS_KEPT)) this.photos.delete(old);
  }

  dispose() {
    this.stopped = true;
    this.photos.clear();
    this.waiting.clear();
  }
}

const siteOf = (url: string | null) =>
  url && URL.canParse(url) ? new URL(url).hostname.replace(/^www\./, "") : "Link";

/** The front of any kind of card. `again` is called when a photo that was still loading has come in. */
export function drawCard(pen: Pen, w: number, h: number, piece: Piece, tint: readonly [string, string], photos: Photos, again: () => void) {
  const photo = piece.picture ? photos.get(piece.picture, again) : null;
  pen.textAlign = "left";
  if (piece.picture) {
    pen.fillStyle = photo ? "#fff" : PAPER;
    pen.fillRect(0, 0, w, h);
    if (photo) {
      const scale = Math.min(w / photo.width, h / photo.height);
      const [across, down] = [photo.width * scale, photo.height * scale];
      pen.imageSmoothingQuality = "high";
      pen.drawImage(photo, (w - across) / 2, (h - down) / 2, across, down);
    }
  } else if (piece.block) drawModel(pen, w, h, piece.block, tint[0]);
  else if (piece.kind === "video") drawPlay(pen, w, h);
  else if (piece.kind === "onshape") drawPart(pen, w, h);
  else if (piece.kind === "note" || piece.kind === "sketch" || piece.kind === "picture") {
    pen.fillStyle = piece.kind === "note" ? NOTE_COLORS[piece.color % NOTE_COLORS.length] : "#fff";
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = INK;
    pen.font = font(600, h * 0.12);
    paragraph(pen, piece.body || piece.title, w * 0.07, h * 0.19, w * 0.86, h * 0.1464, 5);
  } else {
    pen.fillStyle = "#fff";
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = tint[1];
    pen.fillRect(0, 0, w, h * 0.17);
    pen.fillStyle = "#fff";
    pen.fillText(fit(pen, siteOf(piece.url), w * 0.9, h * 0.085, 600), w * 0.05, h * 0.115);
    pen.fillStyle = INK;
    pen.font = font(500, h * 0.092);
    paragraph(pen, piece.body || piece.title, w * 0.05, h * 0.31, w * 0.9, h * 0.122, 6);
  }
  if (piece.hidden) drawHidden(pen, w, h);
}

function drawModel(pen: Pen, w: number, h: number, block: string, color: string) {
  pen.fillStyle = color;
  pen.fillRect(0, 0, w, h);
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  drawBlock(canvas, block);
  pen.drawImage(canvas, 0, 0);
}

function drawPlay(pen: Pen, w: number, h: number) {
  pen.fillStyle = "#14253b";
  pen.fillRect(0, 0, w, h);
  pen.fillStyle = "#ffc548";
  pen.beginPath();
  pen.arc(w / 2, h / 2, h * 0.23, 0, Math.PI * 2);
  pen.fill();
  pen.fillStyle = "#14253b";
  pen.beginPath();
  pen.moveTo(w / 2 - h * 0.07, h / 2 - h * 0.12);
  pen.lineTo(w / 2 + h * 0.14, h / 2);
  pen.lineTo(w / 2 - h * 0.07, h / 2 + h * 0.12);
  pen.fill();
}

/** A gear rack, for Onshape links. */
function drawPart(pen: Pen, w: number, h: number) {
  pen.fillStyle = "#e8eff9";
  pen.fillRect(0, 0, w, h);
  pen.save();
  pen.scale(w / 290, h / 190);
  pen.translate(0, 8);
  pen.strokeStyle = "#2459aa";
  pen.lineWidth = 2.6;
  pen.lineJoin = "round";
  const parts: [fill: string | null, path: string][] = [
    ["#bcd6f7", "M30 92 180 40l74 26-8 22-70 26-18-6L46 128z"],
    ["#dbe9fb", "M30 92 180 40l74 26L104 118z"],
    [null, "M46 128l4-12 10 6 4-12 10 6 4-12 10 5 4-12 10 5 4-12 10 5"],
    [null, "M135 70a15 8 0 1 0 30 0a15 8 0 1 0-30 0"],
    [null, "M30 146 104 172l146-54"],
  ];
  for (const [fill, path] of parts) {
    const shape = new Path2D(path);
    if (fill) {
      pen.fillStyle = fill;
      pen.fill(shape);
    }
    pen.stroke(shape);
  }
  pen.restore();
}

/** Only leads see hidden cards. They look washed out and say so. */
function drawHidden(pen: Pen, w: number, h: number) {
  pen.save();
  pen.globalAlpha = 0.68;
  pen.fillStyle = PAPER;
  pen.fillRect(0, 0, w, h);
  pen.restore();
  drawBadge(pen, w * 0.03, w * 0.03, h * 0.15, "Hidden");
}

export function drawBadge(pen: Pen, x: number, y: number, height: number, text: string) {
  pen.font = font(600, height * 0.66);
  pen.textAlign = "left";
  const width = pen.measureText(text).width + height * 0.7;
  pen.fillStyle = "#14253b";
  pen.beginPath();
  pen.roundRect(x, y, width, height, height * 0.28);
  pen.fill();
  pen.fillStyle = "#fff";
  pen.fillText(text, x + height * 0.35, y + height * 0.73);
}

/** How the votes are divided, as a strip of three colors. */
export function drawVotes(pen: Pen, piece: Piece, x: number, y: number, w: number, h: number) {
  const all = piece.votes.reduce((sum, votes) => sum + votes.length, 0);
  let at = x;
  piece.votes.forEach((votes, i) => {
    if (!votes.length) return;
    const width = (w * votes.length) / all;
    pen.fillStyle = VOTE_COLORS[i];
    pen.fillRect(at, y, width, h);
    at += width;
  });
}
