import { useCallback, useEffect, useRef } from "react";
import { setLook } from "../_actions";
import type { Look } from "../_lib/look";

const SAVE_MS = 600;

/** Puts an outfit on right away, and saves it when the changing stops for a moment. */
export function useLook(applyLook: (look: Look) => void, say: (message: string) => void) {
  const waiting = useRef<Look | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const look = waiting.current;
    waiting.current = null;
    if (!look) return;
    try {
      const answer = await setLook(look);
      if (!answer.ok) say(answer.error);
    } catch {
      say("Your outfit didn’t get saved. Check your connection and change something again.");
    }
  }, [say]);

  useEffect(() => {
    const leave = () => void save();
    window.addEventListener("pagehide", leave);
    return () => {
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, [save]);

  return useCallback(
    (look: Look) => {
      applyLook(look);
      waiting.current = look;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => void save(), SAVE_MS);
    },
    [applyLook, save],
  );
}
