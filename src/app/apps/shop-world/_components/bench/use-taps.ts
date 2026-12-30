import { useCallback, useRef } from "react";

/** A second press this soon is the other half of a double-click. */
const DOUBLE_MS = 500;

/**
 * Makes a double-click count as one tap, and lets nothing be sent twice.
 * `tap(name, run)` does nothing while an earlier tap with that name is still running, or only just happened.
 */
export function useTaps() {
  const taken = useRef(new Set<string>());
  return useCallback(async (name: string, run: () => void | Promise<void>) => {
    if (taken.current.has(name)) return;
    taken.current.add(name);
    const rest = new Promise((done) => setTimeout(done, DOUBLE_MS));
    try {
      await run();
    } finally {
      void rest.then(() => taken.current.delete(name));
    }
  }, []);
}
