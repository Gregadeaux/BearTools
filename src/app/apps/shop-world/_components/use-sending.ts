import { useRef, useState } from "react";

/**
 * Sends one thing at a time. A second press while the first is on its way does nothing, even one from the same double-click.
 * The job answers true when it worked and its form goes away: then nothing can be sent any more.
 */
export function useSending() {
  const isLocked = useRef(false);
  const [busy, setBusy] = useState(false);

  async function send(job: () => Promise<boolean>) {
    if (isLocked.current) return;
    isLocked.current = true;
    setBusy(true);
    let isOver = false;
    try {
      isOver = await job();
    } finally {
      if (!isOver) {
        isLocked.current = false;
        setBusy(false);
      }
    }
  }
  return { busy, send };
}
