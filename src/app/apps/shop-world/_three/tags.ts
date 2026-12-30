// Name tags and tips: page elements that float above things in the 3D world.
import { Vector3, type Camera } from "three";

export type Tag = {
  setText(text: string): void;
  setShown(shown: boolean): void;
  /**
   * Puts it above a point in the world, inside the edges. Hides it when the point is out of sight.
   * With `taken`, it moves up to keep clear of those tags, and hides when there is no room. `stay`: hides without moving up.
   */
  pin(x: number, y: number, z: number, camera: Camera, taken?: Box[], stay?: boolean): void;
  /** Where it is on the canvas. */
  readonly at: { x: number; y: number };
  remove(): void;
};

/** The middle of a tag's lower edge, and half its width. */
export type Box = { x: number; y: number; half: number };
const LINE = 27;

type Kind = "me" | "mate" | "tip";
const LOOKS: Record<Kind, string> = {
  me: "z-2 border-(--toolbox-ink) bg-(--toolbox-gold) text-(--toolbox-ink)",
  mate: "z-1 border-(--toolbox-navy) bg-(--toolbox-navy) text-(--toolbox-card)",
  tip: "z-3 border-(--toolbox-ink) bg-(--toolbox-card) text-(--toolbox-ink)",
};
const spot = new Vector3();

export class Tags {
  readonly layer = document.createElement("div");
  private width = 1;
  private height = 1;

  constructor() {
    this.layer.className = "pointer-events-none absolute inset-0 overflow-hidden";
    // The page around the world says the same in buttons and text.
    this.layer.setAttribute("aria-hidden", "true");
  }

  resize(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  make(kind: Kind, text = ""): Tag {
    const element = document.createElement("div");
    element.className = `absolute top-0 left-0 w-max max-w-65 truncate rounded-[9px] border-2 px-2.25 py-px text-sm font-semibold ${LOOKS[kind]}`;
    element.textContent = text;
    element.hidden = true;
    this.layer.append(element);
    // Measuring makes the browser lay out the page, so it is done once per text.
    let half: number | null = null;
    let shown = true;
    const at = { x: 0, y: 0 };
    const hide = (hidden: boolean) => {
      if (element.hidden !== hidden) element.hidden = hidden;
    };
    return {
      at,
      setText(next) {
        if (element.textContent === next) return;
        element.textContent = next;
        half = null;
      },
      setShown(next) {
        shown = next;
        if (!next) hide(true);
      },
      pin: (x, y, z, camera, taken, stay = false) => {
        spot.set(x, y, z).project(camera);
        at.x = ((spot.x + 1) / 2) * this.width;
        at.y = ((1 - spot.y) / 2) * this.height;
        const visible = shown && (kind !== "mate" || Math.abs(spot.x) < 1.02);
        hide(!visible);
        if (!visible) return;
        half ??= element.offsetWidth / 2 + 6;
        const left = Math.max(half, Math.min(this.width - half, at.x));
        let top = Math.max(34, at.y);
        if (taken) {
          const wide = half;
          const inTheWay = () =>
            taken.find((one) => Math.abs(one.x - left) < one.half + wide - 8 && Math.abs(one.y - top) < LINE);
          // It may sit on top of one other tag. Any higher and it would float far above its bear.
          const other = inTheWay();
          if (other && !stay) top = other.y - LINE;
          if (inTheWay() || top < 30) return hide(true);
          taken.push({ x: left, y: top, half: wide });
        }
        element.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px) translate(-50%, -100%)`;
      },
      remove: () => element.remove(),
    };
  }
}
