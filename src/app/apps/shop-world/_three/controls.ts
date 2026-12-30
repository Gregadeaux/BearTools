// Mouse, touch and keyboard on the canvas.
const DRAG_PIXELS = 6;
const WALK_KEYS: Record<string, readonly [number, number]> = {
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
};
/** Places where arrow keys and letters already mean something. */
const BUSY = "input, textarea, select, [contenteditable], dialog, [role=dialog], [role=menu], [role=listbox], [role=tablist], [role=radiogroup], [role=toolbar], [role=slider]";

export type ControlEvents = {
  /** A click or tap, in pixels on the canvas. */
  tap(x: number, y: number): void;
  drag(dx: number, dy: number): void;
  zoom(times: number): void;
  enter(): void;
  /** The mouse is here without a button down, or null when it left. */
  hover(at: { x: number; y: number } | null): void;
};

export class Controls {
  private pointers = new Map<number, { x: number; y: number }>();
  private keys = new Set<string>();
  private moved = 0;
  private pinch = 0;
  private stop = new AbortController();
  /** The last thing used was the keyboard, so tips follow your bear instead of the mouse. */
  byKeyboard = false;

  constructor(private canvas: HTMLCanvasElement, private events: ControlEvents) {
    const { signal } = this.stop;
    canvas.addEventListener("pointerdown", this.down, { signal });
    canvas.addEventListener("pointermove", this.move, { signal });
    canvas.addEventListener("pointerup", this.up, { signal });
    canvas.addEventListener("pointercancel", (event) => this.pointers.delete(event.pointerId), { signal });
    canvas.addEventListener("pointerleave", () => events.hover(null), { signal });
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        events.zoom(Math.exp(event.deltaY * 0.001));
      },
      { passive: false, signal },
    );
    window.addEventListener("keydown", this.press, { signal });
    window.addEventListener("keyup", (event) => this.keys.delete(event.key.toLowerCase()), { signal });
    window.addEventListener("blur", () => this.keys.clear(), { signal });
  }

  /** Where the walking keys point, or null when none is down. */
  direction(): { x: number; z: number } | null {
    let x = 0;
    let z = 0;
    for (const key of this.keys) {
      x += WALK_KEYS[key][0];
      z += WALK_KEYS[key][1];
    }
    [x, z] = [Math.sign(x), Math.sign(z)];
    return x || z ? { x, z } : null;
  }

  release() {
    this.keys.clear();
    this.pointers.clear();
  }

  dispose() {
    this.stop.abort();
    this.release();
  }

  private at(event: PointerEvent) {
    const box = this.canvas.getBoundingClientRect();
    return { x: event.clientX - box.left, y: event.clientY - box.top };
  }

  private spread() {
    const [a, b] = [...this.pointers.values()];
    return Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
  }

  private down = (event: PointerEvent) => {
    if (event.button > 0) return;
    this.byKeyboard = false;
    this.pointers.set(event.pointerId, this.at(event));
    this.canvas.setPointerCapture(event.pointerId);
    // A second finger is never a tap.
    this.moved = this.pointers.size > 1 ? Infinity : 0;
    if (this.pointers.size === 2) this.pinch = this.spread();
  };

  private move = (event: PointerEvent) => {
    const before = this.pointers.get(event.pointerId);
    const now = this.at(event);
    if (!before) {
      this.byKeyboard = false;
      if (event.pointerType === "mouse") this.events.hover(now);
      return;
    }
    this.pointers.set(event.pointerId, now);
    if (this.pointers.size === 2) {
      const spread = this.spread();
      this.events.zoom(this.pinch / spread);
      this.pinch = spread;
      return;
    }
    const [dx, dy] = [now.x - before.x, now.y - before.y];
    this.moved += Math.abs(dx) + Math.abs(dy);
    if (this.moved > DRAG_PIXELS) this.events.drag(dx, dy);
  };

  private up = (event: PointerEvent) => {
    if (!this.pointers.delete(event.pointerId) || this.moved > DRAG_PIXELS) return;
    const { x, y } = this.at(event);
    this.events.tap(x, y);
  };

  private press = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return;
    const { target } = event;
    if (target instanceof Element && target.closest(BUSY)) return;
    // An open dialog can leave the focus on the page itself.
    if (document.querySelector("dialog[open], [role=dialog]")) return;
    const key = event.key.toLowerCase();
    if (key in WALK_KEYS) {
      this.byKeyboard = true;
      this.keys.add(key);
      if (target === this.canvas || target === document.body) event.preventDefault();
    } else if (key === "enter" && target === this.canvas) {
      this.byKeyboard = true;
      event.preventDefault();
      this.events.enter();
    }
  };
}
