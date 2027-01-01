export type Unit = "mm" | "in";

export const MM_PER_INCH = 25.4;

/**
 * Reads a length the way people type one: 12.7, 1/2, 1 1/8, 1-1/8, 10mm, 0.5", .5 in.
 * A number without a unit is in `unit`. Returns millimetres, or null if it isn't a length.
 */
export function parseLength(text: string, unit: Unit): number | null {
  const match =
    /^(?:(\d+)[\s-]+)?(\d*\.?\d+|\d+\.)(?:\s*\/\s*(\d+))?\s*(mm|in|inch|inches|"|”|″)?$/i.exec(
      text.trim(),
    );
  if (!match) return null;
  const [, whole, main, divisor, suffix] = match;
  // "1 5" is a typo, not 1 + 5: a leading whole number only goes with a fraction.
  if (whole && !divisor) return null;
  if (divisor && Number(divisor) === 0) return null;
  const value = Number(whole ?? 0) + Number(main) / Number(divisor ?? 1);
  const typed: Unit = suffix ? (suffix.toLowerCase() === "mm" ? "mm" : "in") : unit;
  return typed === "in" ? value * MM_PER_INCH : value;
}

/** The bare number, for a text box. */
export function lengthText(mm: number, unit: Unit): string {
  return unit === "in"
    ? String(Number((mm / MM_PER_INCH).toFixed(4)))
    : String(Number(mm.toFixed(3)));
}

/** The number with its unit, for reading. */
export function formatLength(mm: number, unit: Unit): string {
  return unit === "in"
    ? `${Number((mm / MM_PER_INCH).toFixed(3))} in`
    : `${Number(mm.toFixed(2))} mm`;
}
