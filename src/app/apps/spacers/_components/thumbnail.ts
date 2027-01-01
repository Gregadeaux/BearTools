import { outerOutline, circumradius } from "../_lib/spacer";
import type { Placed } from "../_lib/stl";
import { spacerPath } from "./outline-path";

const WIDTH = 480;
const HEIGHT = 360;

/** A small picture of the parts from above, for BearParts' lists. Null if the browser can't draw it. */
export async function drawThumbnail(parts: Placed[]): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context || !parts.length) return null;

  const reach = parts.map((part) => circumradius(outerOutline(part.spacer)));
  const x0 = Math.min(...parts.map((part, i) => part.x - reach[i]));
  const x1 = Math.max(...parts.map((part, i) => part.x + reach[i]));
  const y0 = Math.min(...parts.map((part, i) => part.y - reach[i]));
  const y1 = Math.max(...parts.map((part, i) => part.y + reach[i]));
  const scale = Math.min((WIDTH - 24) / (x1 - x0), (HEIGHT - 24) / (y1 - y0));

  context.translate(WIDTH / 2, HEIGHT / 2);
  context.scale(scale, -scale);
  context.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  context.lineWidth = 2 / scale;
  // The app's own colors, read from the page so they follow the theme.
  const app = document.querySelector("[data-tool=spacers]") ?? document.body;
  const color = getComputedStyle(app).getPropertyValue("--app-accent").trim();
  if (color) {
    context.fillStyle = color;
    context.strokeStyle = color;
  }
  for (const part of parts) {
    const path = new Path2D(spacerPath(part.spacer));
    context.save();
    context.translate(part.x, part.y);
    context.globalAlpha = 0.25;
    context.fill(path, "evenodd");
    context.globalAlpha = 1;
    context.stroke(path);
    context.restore();
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
