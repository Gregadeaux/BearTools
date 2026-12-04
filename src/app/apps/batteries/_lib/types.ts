// The shapes the server hands to the browser. Dates travel as milliseconds since 1970.

export type Reading = {
  id: number;
  batteryId: number;
  /** Ohms. */
  resistance: number;
  /** Volts. */
  voltage: number;
  /** Percent. Null for readings logged before charge was recorded. */
  charge: number | null;
  measuredAt: number;
};

export type Battery = {
  id: number;
  name: string;
  year: number;
  fishy: boolean;
  fishyNote: string | null;
  fishyAt: number | null;
  /** Oldest first. */
  readings: Reading[];
};

export type FormState = { error: string | null; ok: boolean };

/**
 * WPILib's battery guide: above 0.020 ohms, think twice before using the battery
 * in competition. CTRE itself publishes no number.
 * https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/robot-battery.html
 */
export const RESISTANCE_LIMIT = 0.02;

/** What the forms accept; anything outside is almost certainly a typo. */
export const LIMITS = {
  resistance: { min: 0.001, max: 0.2 },
  voltage: { min: 5, max: 16 },
  // The Beak can show more than 100% on a battery fresh off the charger.
  charge: { min: 0, max: 150 },
} as const;
