const DOUBLE_MS = 500;
let last = { thing: "", at: 0 };

/**
 * The second half of a double-click on the same thing. For votes, where it would take the first half back.
 * The time counts from when the first half is on the screen, because someone with a slow phone
 * who presses again before anything has changed isn't changing their mind.
 */
export function isSecondTap(thing: string): boolean {
  const isSecond = last.thing === thing && performance.now() - last.at < DOUBLE_MS;
  const tap = { thing, at: Infinity };
  last = tap;
  requestAnimationFrame(() => requestAnimationFrame(() => (tap.at = performance.now())));
  return isSecond;
}
