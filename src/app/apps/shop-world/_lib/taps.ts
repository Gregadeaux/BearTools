const DOUBLE_MS = 500;
let last = { thing: "", at: 0 };

/** The second half of a double-click on the same thing. For votes, where it would take the first half back. */
export function isSecondTap(thing: string): boolean {
  const at = performance.now();
  const isSecond = last.thing === thing && at - last.at < DOUBLE_MS;
  last = { thing, at };
  return isSecond;
}
