import type { LiveBear, LiveEvent, PersonId, Place } from "../_lib/types";

/**
 * Everyone else's bears. They move many times a second, so they are kept outside of React:
 * only what draws them listens, and nothing else renders again for a step.
 */
export type Bears = {
  all(): LiveBear[];
  /** Who is at this place, as text, so that it only changes when someone comes or goes. */
  at(place: Place): string;
  listen(changed: () => void): () => void;
  tell(event: Extract<LiveEvent, { type: "hello" | "bear" | "gone" }>): void;
  clear(): void;
};

export function makeBears(): Bears {
  let bears = new Map<PersonId, LiveBear>();
  let list: LiveBear[] = [];
  const listeners = new Set<() => void>();
  const changed = () => {
    list = [...bears.values()];
    for (const listener of listeners) listener();
  };
  return {
    all: () => list,
    at: (place) => list.filter((bear) => bear.place === place).map(({ person }) => person).join(" "),
    listen(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    tell(event) {
      if (event.type === "hello") bears = new Map(event.bears.map((bear) => [bear.person, bear]));
      else if (event.type === "bear") bears.set(event.bear.person, event.bear);
      else if (!bears.delete(event.person)) return;
      changed();
    },
    clear() {
      if (bears.size === 0) return;
      bears = new Map();
      changed();
    },
  };
}
