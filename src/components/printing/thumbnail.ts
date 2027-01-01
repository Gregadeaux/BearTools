import { reach, type Placed, type Solid } from "@/lib/printing/solid";
import { topView } from "./top-view";

const WIDTH = 480;
const HEIGHT = 360;

/** A small picture of the parts from above, for BearParts' lists. Null if the browser can't draw it. */
export async function drawThumbnail(parts: Placed[]): Promise<Blob | null> {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context || !parts.length) return null;

  const sizes = parts.map(({ solid }) => Math.max(...solid.rings.map((ring) => reach(ring.profile))));
  const x0 = Math.min(...parts.map((part, i) => part.x - sizes[i]));
  const x1 = Math.max(...parts.map((part, i) => part.x + sizes[i]));
  const y0 = Math.min(...parts.map((part, i) => part.y - sizes[i]));
  const y1 = Math.max(...parts.map((part, i) => part.y + sizes[i]));
  const scale = Math.min((WIDTH - 24) / (x1 - x0), (HEIGHT - 24) / (y1 - y0));

  context.translate(WIDTH / 2, HEIGHT / 2);
  context.scale(scale, -scale);
  context.translate(-(x0 + x1) / 2, -(y0 + y1) / 2);
  context.lineWidth = 2 / scale;
  // The app's own colors, read from the page so they follow the theme.
  const app = document.querySelector("[data-tool]") ?? document.body;
  const color = getComputedStyle(app).getPropertyValue("--app-accent").trim();
  if (color) {
    context.fillStyle = color;
    context.strokeStyle = color;
  }
  const views = new Map<Solid, { body: Path2D; lines: Path2D }>();
  for (const part of parts) {
    let view = views.get(part.solid);
    if (!view) {
      const { body, lines } = topView(part.solid);
      view = { body: new Path2D(body), lines: new Path2D(lines) };
      views.set(part.solid, view);
    }
    context.save();
    context.translate(part.x, part.y);
    context.globalAlpha = 0.25;
    context.fill(view.body, "evenodd");
    context.globalAlpha = 1;
    context.stroke(view.body);
    context.stroke(view.lines);
    context.restore();
  }
  return new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
}
