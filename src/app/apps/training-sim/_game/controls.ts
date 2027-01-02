// What the driver holds: a gamepad, the keyboard, or two thumbs on a touch screen. All of them become the same sticks.
import { IDLE, type Sticks } from "../_lib/driver-input";
import { clamp } from "../_lib/math";

export type Source = "keyboard" | "gamepad" | "touch";
/** Everything a button can do besides driving. */
export type Action = "go" | "pause" | "restart";
type Axis = "forward" | "left" | "spin";
/** How far a thumb on the screen is from where it landed: to the right and down, -1 to 1. */
export type Thumb = { x: number; y: number; down: boolean };
const REST: Thumb = { x: 0, y: 0, down: false };

const KEYS: Record<string, { axis: Axis; way: number }> = {
  KeyW: { axis: "forward", way: 1 }, KeyS: { axis: "forward", way: -1 },
  KeyA: { axis: "left", way: 1 }, KeyD: { axis: "left", way: -1 },
  ArrowLeft: { axis: "spin", way: 1 }, ArrowRight: { axis: "spin", way: -1 },
  KeyJ: { axis: "spin", way: 1 }, KeyL: { axis: "spin", way: -1 },
};
const ACTIONS: Record<string, Action> = { Enter: "go", KeyP: "pause", Escape: "pause", KeyR: "restart" };
/** Would scroll the page while someone is driving. */
const SCROLLS = new Set(["Space", "ArrowUp", "ArrowDown"]);
/** How much of its way a key moves the stick each second. In our match logs a thumb needs 80 ms for all of it. */
const PRESS = 12;
/** Share of full stick while Shift is down. */
const SLOW = 0.6;

/** Buttons of a gamepad in the browser's standard layout, named as on an Xbox controller. */
const PAD = { a: 0, x: 2, back: 8, start: 9 };
/** A stick this far from the middle means the driver uses this gamepad. */
const AWAKE = 0.15;

export class Controls {
  source: Source = "keyboard";
  /** The left stick turns and the right one drives. */
  swap = false;

  private readonly thumbs: Record<"left" | "right", Thumb> = { left: { ...REST }, right: { ...REST } };
  private readonly held = new Set<string>();
  private readonly keys: Record<Axis, number> = { forward: 0, left: 0, spin: 0 };
  private pressed = new Set<number>();

  /** `area` is where keys count. Keys typed in the rest of the page belong to the page. */
  constructor(private readonly area: HTMLElement, private readonly onAction: (action: Action) => void) {
    window.addEventListener("keydown", this.down);
    window.addEventListener("keyup", this.up);
    window.addEventListener("blur", this.release);
  }

  dispose() {
    window.removeEventListener("keydown", this.down);
    window.removeEventListener("keyup", this.up);
    window.removeEventListener("blur", this.release);
  }

  private readonly down = (event: KeyboardEvent) => {
    const { target, code } = event;
    const ours = target === document.body || (target instanceof Node && this.area.contains(target));
    if (!ours || event.ctrlKey || event.metaKey || event.altKey) return;
    const button = target instanceof HTMLButtonElement;
    if (code in KEYS || SCROLLS.has(code)) {
      // A button under the focus still works with the space bar.
      if (button && code === "Space") return;
      event.preventDefault();
      this.held.add(code);
      this.source = "keyboard";
    } else if (code === "ShiftLeft" || code === "ShiftRight") {
      this.held.add(code);
    } else if (code in ACTIONS && !event.repeat && !(button && code === "Enter")) {
      this.source = "keyboard";
      this.onAction(ACTIONS[code]);
    }
  };

  setThumb(side: "left" | "right", thumb: Thumb) {
    this.thumbs[side] = thumb;
  }

  private readonly up = (event: KeyboardEvent) => this.held.delete(event.code);
  private readonly release = () => this.held.clear();

  /** Where the sticks are now. Call it for every picture, so that no button press gets lost. */
  read(seconds: number): Sticks {
    const pad = this.readPad();
    if (pad) return pad;
    const { left, right } = this.thumbs;
    if (left.down || right.down) {
      this.source = "touch";
      return this.sticks(left, right, false);
    }
    const keys = this.readKeys(seconds);
    return this.source === "gamepad" ? IDLE : keys;
  }

  private sticks(left: { x: number; y: number }, right: { x: number; y: number }, lock: boolean): Sticks {
    const [drive, turn] = this.swap ? [right, left] : [left, right];
    return { forward: -drive.y, left: -drive.x, spin: -turn.x, lock };
  }

  private readPad(): Sticks | null {
    const pads = [...(navigator.getGamepads?.() ?? [])].flatMap((one) => (one?.connected && one.axes.length >= 4 ? [one] : []));
    const [pad] = pads.toSorted((a, b) => b.timestamp - a.timestamp);
    if (!pad) return null;
    const now = new Set(pad.buttons.flatMap(({ pressed }, i) => (pressed ? [i] : [])));
    const [x, y, u, v] = pad.axes;
    if (now.size > 0 || Math.max(...[x, y, u, v].map(Math.abs)) > AWAKE) this.source = "gamepad";
    const fresh = (button: number) => now.has(button) && !this.pressed.has(button);
    if (fresh(PAD.a)) this.onAction("go");
    if (fresh(PAD.start)) this.onAction("pause");
    if (fresh(PAD.back)) this.onAction("restart");
    this.pressed = now;
    if (this.source !== "gamepad") return null;
    return this.sticks({ x, y }, { x: u, y: v }, now.has(PAD.x));
  }

  private readKeys(seconds: number): Sticks {
    for (const axis of Object.keys(this.keys) as Axis[]) {
      let way = 0;
      for (const code of this.held) if (KEYS[code]?.axis === axis) way += KEYS[code].way;
      way = clamp(way, -1, 1) * (this.held.has("ShiftLeft") || this.held.has("ShiftRight") ? SLOW : 1);
      const reach = PRESS * seconds;
      this.keys[axis] += clamp(way - this.keys[axis], -reach, reach);
    }
    return { ...this.keys, lock: this.held.has("Space") };
  }
}
