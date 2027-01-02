// Every number that decides how the robot drives, in one place. SI units.
//
// LOGS: from our own robot's matches or its drive characterization, October 2026. The README says how.
// SOURCED: from a vendor or another team, see the README.
// ESTIMATE: a reasonable guess. Replace these first when better data turns up.

const INCH = 0.0254;
const TURN = 2 * Math.PI;

/** Motor constants at 12 V. SOURCED: ReCalc, the same values the Shot Calculator uses. */
const KRAKEN_X60_FOC = { freeSpeed: 5784, stallTorque: 9.362, stallCurrent: 476.098, freeCurrent: 3.496 };
const NOMINAL_VOLTS = 12;
const resistance = NOMINAL_VOLTS / KRAKEN_X60_FOC.stallCurrent;

export const MOTOR = {
  resistance,
  /** N·m per amp. */
  kt: KRAKEN_X60_FOC.stallTorque / KRAKEN_X60_FOC.stallCurrent,
  /** Volts per rad/s. */
  ke: (NOMINAL_VOLTS - KRAKEN_X60_FOC.freeCurrent * resistance) / ((KRAKEN_X60_FOC.freeSpeed * TURN) / 60),
};

export const CHASSIS = {
  /** From the robot's center to a wheel, along each side. LOGS: 22 in between wheels. */
  wheelOffset: 11 * INCH,
  /** From the center to the outside of the bumpers. ESTIMATE: 27.5 in frame plus 3.25 in a side. */
  half: (27.5 * INCH) / 2 + 3.25 * INCH,
  /** 150 lb with bumpers and battery. */
  mass: 68,
  /** LOGS: kg·m² about the vertical axis, give or take 1.5. */
  inertia: 9,
  /** ESTIMATE: center of gravity above the carpet. Moves weight between the wheels. */
  gravityHeight: 0.2,
  /** Low enough for the 22.25 in trench. */
  height: 0.55,
};

export const WHEEL = {
  /** Motor turns for one wheel turn: SDS MK5n, R2. LOGS: our motors and wheels turn like that. */
  ratio: 6.03,
  /** LOGS: amps the robot code allows in each drive motor, as on October 24. Above the grip limit the wheels would spin. */
  currentLimit: 43,
  /** LOGS: friction coefficient between tread and carpet. */
  grip: 1.1,
  /** LOGS: 2 in, as the robot code has it. */
  radius: 2 * INCH,
  /** ESTIMATE: kg·m², wheel, gears and motor rotor seen at the wheel. */
  inertia: 0.004,
  /** LOGS: share of the motor's torque that moves the robot in a match. With nothing in the way it is 0.81. */
  efficiency: 0.74,
  /** LOGS: N·m that always works against rolling, from kS. */
  drag: 1.1,
  /** LOGS: a rolling tread has to slip before it pulls. At this many m/s it has three quarters of its grip. */
  slipSpeed: 0.35,
  /** ESTIMATE: the same for a wheel that stands still, which hardly creeps, and the rolling speed from which it does. */
  holdSpeed: 0.05,
  rollsAt: 0.3,
  /** LOGS, roughly: grip kept once a wheel spins or skids freely. */
  slidingShare: 0.78,
};

/** How the robot code turns a wanted wheel speed into volts, per wheel turn per second. LOGS. */
export const VELOCITY_CONTROL = { kS: 0.285, kV: 0.737, kP: 0.31 };

/** How fast a module turns to a new direction. LOGS: in matches the sim's modules stay within about 2 degrees of the real ones. */
export const STEER = { gain: 32, maxSpeed: 24, maxAcceleration: 700 };

export const ELECTRICAL = {
  /** LOGS: battery volts while the drive motors rest and the rest of the robot runs, and the volts lost for each amp they draw. */
  restVolts: 11.2,
  resistance: 0.0155,
  /** ESTIMATE: supply current limit per drive motor. */
  supplyLimit: 70,
};

/** ESTIMATE: how bumpers squash, damp and grip. Once the foam is flat, the wood behind it is many times stiffer. */
export const BUMPER = { stiffness: 60000, damping: 0.45, foam: 0.05, wood: 25, friction: 0.45, wallFriction: 0.25 };

/**
 * How the robot code turns the sticks into speeds. LOGS.
 * The robot itself tops out near 4.3 m/s, because the battery never holds 12 V.
 */
export const STICKS = {
  /** Share of the way around the middle that does nothing. */
  driveDeadband: 0.1,
  turnDeadband: 0.133,
  /** 1 would be a straight line from stick to speed. Higher is gentler near the middle. */
  curve: 2,
  /** Asked for at full stick: 17.5 ft/s and 1.12 turns/s, in m/s and rad/s. */
  speed: 17.5 * 12 * INCH,
  spin: 7.04,
};
