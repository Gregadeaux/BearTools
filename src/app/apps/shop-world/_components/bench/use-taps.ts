import { useCallback, useEffect, useRef } from "react";

/** A second press this soon is the other half of a double-tap. */
const DOUBLE_MS = 500;

/** Waits until what just changed is on the screen, which can take a while on a slow phone with a 3D view. */
const painted = () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/**
 * Makes a double-tap count as one tap, and lets nothing be sent twice.
 * `tap(name, run)` does nothing while an earlier tap with that name is still running, or was only just seen to work:
 * someone who presses again before anything has changed isn't changing their mind.
 */
export function useTaps() {
  const taken = useRef(new Set<string>());
  return useCallback(async (name: string, run: () => void | Promise<void>) => {
    if (taken.current.has(name)) return;
    taken.current.add(name);
    const seen = painted().then(() => wait(DOUBLE_MS));
    try {
      await run();
    } finally {
      void seen.then(() => taken.current.delete(name));
    }
  }, []);
}

const PRESS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click"] as const;
/** How far apart the two halves of a double-tap can be, in pixels. */
const SAME_SPOT = 24;

/**
 * Drops the second half of a double-tap on any button while the bench is open. The first half may have opened or
 * closed something, and then the second would land on what is there now: next to a new dialog, which closes it again,
 * or on a button that was behind an old one.
 */
export function useSingleTaps() {
  useEffect(() => {
    const before = new Map<string, { x: number; y: number; at: number }>();
    const check = (event: MouseEvent) => {
      // The keyboard presses a button without a place.
      if (event.type === "click" && event.detail === 0) return;
      const { type, clientX: x, clientY: y, timeStamp: at } = event;
      const last = before.get(type);
      const isSecond = last && at - last.at < DOUBLE_MS && Math.hypot(x - last.x, y - last.y) < SAME_SPOT;
      if (isSecond) {
        event.preventDefault();
        event.stopImmediatePropagation();
      } else if (event.target instanceof Element && event.target.closest("button")) before.set(type, { x, y, at });
      else before.delete(type);
    };
    for (const type of PRESS) window.addEventListener(type, check, { capture: true });
    return () => {
      for (const type of PRESS) window.removeEventListener(type, check, { capture: true });
    };
  }, []);
}
