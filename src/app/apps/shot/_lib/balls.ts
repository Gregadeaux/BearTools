// Game pieces teams have had to shoot. Sizes and weights are from the game manuals
// (see the README), except the Power Cell's weight, which its manual does not give.
// Firmness is a rough starting point, not a measurement: press your own ball on a scale.

export type BallPreset = {
  id: string;
  name: string;
  /** Inches. */
  diameter: number;
  /** Pounds. */
  weight: number;
  /** Moment of inertia as a fraction of m·r²: 0.4 solid or foam, 0.67 thin shell. */
  inertia: number;
  /** Pounds of force to squash it one inch. A guess; see the README. */
  firmness: number;
};

export const BALLS: BallPreset[] = [
  {
    id: "fuel-2026",
    name: "2026 Fuel (5.9 in foam)",
    diameter: 5.91,
    weight: 0.47,
    inertia: 0.4,
    firmness: 12,
  },
  {
    id: "cargo-2022",
    name: "2022 Cargo (9.5 in inflated)",
    diameter: 9.5,
    weight: 0.59,
    inertia: 0.67,
    firmness: 25,
  },
  {
    id: "power-cell-2020",
    name: "2020 Power Cell (7 in foam)",
    diameter: 7,
    weight: 0.31,
    inertia: 0.5,
    firmness: 10,
  },
  {
    id: "fuel-2017",
    name: "2017 Fuel (5 in wiffle)",
    diameter: 5,
    weight: 0.16,
    inertia: 0.67,
    firmness: 30,
  },
];

export const CUSTOM_BALL = "custom";
