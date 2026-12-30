import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { readNumber, readSpot, spotAddress, type Spot } from "./spot";
import { useCalm } from "./use-calm";

const FADE_MS = 230;

export type Trip = { spot: Spot; shopId: number };

/**
 * Where the page is, which is always what the address says, so back, forward, reload and shared links work.
 * Going somewhere fades out first, changes the address, and fades in again.
 */
export function useTravel() {
  const params = useSearchParams();
  const calm = useCalm();
  const [fading, setFading] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The ideas you came through by following links between ideas, newest last. */
  const [trail, setTrail] = useState<string[]>([]);

  useEffect(() => {
    // The browser's own back and forward buttons leave the trail too.
    const step = () =>
      setTrail((old) => (old.at(-1) === window.location.search ? old.slice(0, -1) : []));
    window.addEventListener("popstate", step);
    return () => {
      window.removeEventListener("popstate", step);
      clearTimeout(timer.current);
    };
  }, []);

  const spot = useMemo(() => readSpot(params), [params]);

  /** `follow`: by a link from one idea to another. */
  const leave = useCallback((to: Trip, follow = false) => {
    const push = () => {
      setTrail((old) => (follow ? [...old, window.location.search] : []));
      window.history.pushState(null, "", spotAddress(to.shopId, to.spot));
    };
    clearTimeout(timer.current);
    if (calm) {
      push();
      return;
    }
    setFading(true);
    timer.current = setTimeout(() => {
      push();
      setFading(false);
    }, FADE_MS);
  }, [calm]);

  /** Without a fade and without a step in the history. */
  const swap = useCallback((to: Trip) => {
    const next = spotAddress(to.shopId, to.spot);
    if (next !== window.location.search) window.history.replaceState(null, "", next);
  }, []);

  return {
    spot,
    shopId: readNumber(params, "shop"),
    fading,
    canGoBack: trail.length > 0,
    leave,
    swap,
  };
}

/** To the address without anything in it, for when there is no shop to name. */
export const toStart = () => window.history.replaceState(null, "", window.location.pathname);
