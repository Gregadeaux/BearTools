import type { Box } from "./map-layout";

/** Panning and zooming a big sheet of cards inside a frame, by mouse, wheel, trackpad, finger or pen. */
export type MapView = {
  zoom(by: number): void;
  /** Shows all of these boxes. `room`: pixels on the right that something else covers. */
  fit(boxes: Iterable<Box>, room: number, max?: number): void;
  /**
   * Where the sheet starts when an idea opens. `first`: what has to be free to read and press.
   * `covered`: pixels at the bottom that buttons are on top of.
   */
  open(boxes: Map<string, Box>, first: Box[], covered: number): void;
  /** Moves just enough to keep this box in sight. */
  reveal(box: Box, room: number): void;
  dispose(): void;
};

const WIDE = 720;
/** Below where you are. */
const TOP = 76;
/** Things on the sheet that need their own drags and presses. */
const OWN = "button:not(.sw-open), input, a, canvas, [popover], [role=menu], [role=dialog]";

export function makeMapView(frame: HTMLElement, sheet: HTMLElement): MapView {
  let x = 0;
  let y = 0;
  let scale = 1;
  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let spread = 0;

  const show = () => {
    sheet.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
    let dots = 28 * scale;
    while (dots < 16) dots *= 2;
    frame.style.setProperty("--bx", `${x}px`);
    frame.style.setProperty("--by", `${y}px`);
    frame.style.setProperty("--bs", `${dots}px`);
  };
  const zoomAt = (by: number, atX = frame.clientWidth / 2, atY = frame.clientHeight / 2) => {
    const next = Math.min(2, Math.max(0.12, scale * by));
    x = atX - ((atX - x) * next) / scale;
    y = atY - ((atY - y) * next) / scale;
    scale = next;
    show();
  };
  const fit = (boxes: Iterable<Box>, room: number, max = 1) => {
    const list = [...boxes];
    const left = Math.min(...list.map((box) => box.x));
    const top = Math.min(...list.map((box) => box.y));
    const right = Math.max(...list.map((box) => box.x + box.w));
    const bottom = Math.max(...list.map((box) => box.y + box.h));
    const width = frame.clientWidth - room;
    const height = frame.clientHeight - 150;
    scale = Math.min(max, (width - 44) / (right - left), height / (bottom - top));
    x = (width - (left + right) * scale) / 2;
    y = 70 + Math.max(0, (height - (bottom - top) * scale) / 2) - top * scale;
    show();
  };

  const isOwn = ({ target }: Event) => target instanceof Element && target.closest(OWN) !== null;
  const gap = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };

  const down = (event: PointerEvent) => {
    if (isOwn(event) || event.button > 1) return;
    if (fingers.size === 0) moved = 0;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      spread = gap();
      moved = 99;
    }
  };
  const move = (event: PointerEvent) => {
    const before = fingers.get(event.pointerId);
    if (!before) return;
    const dx = event.clientX - before.x;
    const dy = event.clientY - before.y;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const edge = frame.getBoundingClientRect();
      const now = gap();
      x += dx / 2;
      y += dy / 2;
      zoomAt(now / spread, (a.x + b.x) / 2 - edge.left, (a.y + b.y) / 2 - edge.top);
      spread = now;
      return;
    }
    moved += Math.abs(dx) + Math.abs(dy);
    if (moved < 6) return;
    // Only now, so that a tap still ends up on the card it was made on.
    if (!frame.hasPointerCapture(event.pointerId)) frame.setPointerCapture(event.pointerId);
    frame.dataset.drag = "";
    x += dx;
    y += dy;
    show();
  };
  const up = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    if (fingers.size === 0) delete frame.dataset.drag;
  };
  /** The end of a drag isn't a press. */
  const click = (event: MouseEvent) => {
    if (moved >= 6 && event.detail > 0 && !isOwn(event)) event.stopPropagation();
    moved = 0;
  };
  const wheel = (event: WheelEvent) => {
    if (event.target instanceof Element && event.target.closest("[popover], [role=menu], [role=dialog]")) return;
    event.preventDefault();
    const edge = frame.getBoundingClientRect();
    const isStep = event.deltaMode !== 0 || (!event.shiftKey && !event.deltaX && Math.abs(event.deltaY) >= 60);
    if (event.ctrlKey || isStep) {
      const speed = (event.ctrlKey ? 0.01 : 0.0015) * (event.deltaMode ? 20 : 1);
      zoomAt(Math.exp(-event.deltaY * speed), event.clientX - edge.left, event.clientY - edge.top);
    } else {
      x -= event.deltaX;
      y -= event.deltaY;
      show();
    }
  };

  const stop = new AbortController();
  const { signal } = stop;
  frame.addEventListener("pointerdown", down, { signal });
  frame.addEventListener("pointermove", move, { signal });
  frame.addEventListener("pointerup", up, { signal });
  frame.addEventListener("pointercancel", up, { signal });
  frame.addEventListener("click", click, { signal, capture: true });
  frame.addEventListener("wheel", wheel, { signal, passive: false });
  // Tabbing to a card out of sight makes the browser scroll the frame, which would cut the sheet off.
  frame.addEventListener("scroll", () => frame.scrollTo(0, 0), { signal });

  return {
    zoom: (by) => zoomAt(by),
    fit,
    open(boxes, first, covered) {
      const isNarrow = frame.clientWidth <= WIDE;
      const isTouch = window.matchMedia("(pointer: coarse)").matches;
      const least = isNarrow || isTouch ? 0.8 : 0.62;
      const bottom = Math.max(...first.map((box) => box.y + box.h));
      const width = Math.max(...first.map((box) => box.w));
      const free = frame.clientHeight - TOP - covered;
      fit(boxes.values(), 0, 0.85);
      if (scale < least || isNarrow) {
        scale = isNarrow ? Math.min(0.9, (frame.clientWidth - 44) / width, Math.max(least, free / bottom)) : least;
        x = isNarrow ? (frame.clientWidth - width * scale) / 2 : 26;
        y = TOP;
      }
      // Rather the end of a long card and the votes than its start: the title is at the top of the page too.
      y = Math.min(y, TOP + free - bottom * scale);
      show();
    },
    reveal(box, room) {
      const width = frame.clientWidth - room;
      const height = frame.clientHeight;
      const right = x + (box.x + box.w) * scale;
      const left = x + box.x * scale;
      const top = y + box.y * scale;
      const bottom = top + box.h * scale;
      if (right > width - 10) x -= right - width + 24;
      else if (left < 10) x += 24 - left;
      if (top < 66) y += 76 - top;
      else if (bottom > height - 80 && top > 76) y -= Math.min(bottom - height + 90, top - 76);
      show();
    },
    dispose: () => stop.abort(),
  };
}
