// Motor numbers at 12 volts, as used by ReCalc (https://github.com/tervay/recalc,
// app/lib/models/Motor.ts, read December 2026). REV's own pages list lower stall
// torque for the NEO and NEO Vortex; see the README.

export type Motor = {
  id: string;
  name: string;
  /** RPM with nothing attached. */
  freeSpeed: number;
  /** N·m when held still. */
  stallTorque: number;
  /** Amps when held still. */
  stallCurrent: number;
  /** Amps when spinning freely. */
  freeCurrent: number;
};

export const MOTORS: Motor[] = [
  {
    id: "kraken-x60",
    name: "Kraken X60",
    freeSpeed: 6065,
    stallTorque: 7.157,
    stallCurrent: 374.383,
    freeCurrent: 2.83,
  },
  {
    id: "kraken-x60-foc",
    name: "Kraken X60 (FOC)",
    freeSpeed: 5784,
    stallTorque: 9.362,
    stallCurrent: 476.098,
    freeCurrent: 3.496,
  },
  {
    id: "kraken-x44",
    name: "Kraken X44",
    freeSpeed: 7757,
    stallTorque: 4.113,
    stallCurrent: 279.099,
    freeCurrent: 3.156,
  },
  {
    id: "kraken-x44-foc",
    name: "Kraken X44 (FOC)",
    freeSpeed: 7367,
    stallTorque: 5.011,
    stallCurrent: 329.188,
    freeCurrent: 3.231,
  },
  {
    id: "falcon-500",
    name: "Falcon 500",
    freeSpeed: 6380,
    stallTorque: 4.69,
    stallCurrent: 257,
    freeCurrent: 1.5,
  },
  {
    id: "neo-vortex",
    name: "NEO Vortex",
    freeSpeed: 6825,
    stallTorque: 5.957,
    stallCurrent: 391.091,
    freeCurrent: 5.434,
  },
  {
    id: "neo",
    name: "NEO",
    freeSpeed: 5906,
    stallTorque: 4.201,
    stallCurrent: 216.269,
    freeCurrent: 1.782,
  },
  {
    id: "minion",
    name: "Minion",
    freeSpeed: 7703,
    stallTorque: 3.173,
    stallCurrent: 211.607,
    freeCurrent: 2.206,
  },
  {
    id: "neo-550",
    name: "NEO 550",
    freeSpeed: 11710,
    stallTorque: 1.08,
    stallCurrent: 111,
    freeCurrent: 1.1,
  },
  {
    id: "cim",
    name: "CIM",
    freeSpeed: 5330,
    stallTorque: 2.41,
    stallCurrent: 131,
    freeCurrent: 2.7,
  },
];
