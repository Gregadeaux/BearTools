import { useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";

function listen(changed: () => void) {
  const media = matchMedia(QUERY);
  media.addEventListener("change", changed);
  return () => media.removeEventListener("change", changed);
}

/** Whether this person asked their device for less movement. */
export const useCalm = () => useSyncExternalStore(listen, () => matchMedia(QUERY).matches, () => false);
