import { BALLS, CUSTOM_BALL } from "./balls";
import { MOTORS } from "./motors";

// Everything the person can set, and how it travels in a shared link, for example
// /apps/shot?gd=12&gh=72&a=64&motor=kraken-x60&n=2
// Inches, feet, pounds and degrees, as the page shows them.

/** Step 1: the shot. */
export type ShotInputs = {
  ballId: string;
  ballDiameter: number;
  ballWeight: number;
  ballInertia: number;
  shooterKind: "hood" | "roller";
  wheelDiameter: number;
  rollerDiameter: number;
  rollerRatio: number;
  angle: number;
  releaseHeight: number;
  goalKind: "top" | "side";
  goalHeight: number;
  goalDistance: number;
  goalOpening: number;
  /** Nearly every shot is within this many degrees of the release angle. */
  angleSpread: number;
  /** Nearly every shot is within this many RPM of the wheel speed. */
  speedSpread: number;
};

/** Step 2: the shooter. */
export type DriveInputs = {
  motorId: string;
  count: number;
  /** Flywheel RPM divided by motor RPM. */
  ratio: number;
  /** Moment of inertia of everything on the flywheel shaft, lb·in². */
  inertia: number;
  currentLimit: number;
  compression: number;
  /** Balls per second. */
  rate: number;
  /** Pounds of force to squash the ball one inch. */
  firmness: number;
  /** Hardness of the wheel's tread, Shore A. */
  durometer: number;
  wrap: number;
};

export type Settings = { shot: ShotInputs; drive: DriveInputs };

const FIRST_BALL = BALLS[0];

export const DEFAULTS: Settings = {
  shot: {
    ballId: FIRST_BALL.id,
    ballDiameter: FIRST_BALL.diameter,
    ballWeight: FIRST_BALL.weight,
    ballInertia: FIRST_BALL.inertia,
    shooterKind: "hood",
    wheelDiameter: 4,
    rollerDiameter: 2,
    rollerRatio: 1,
    angle: 60,
    releaseHeight: 20,
    goalKind: "top",
    goalHeight: 72,
    goalDistance: 10,
    goalOpening: 42,
    angleSpread: 1,
    speedSpread: 75,
  },
  drive: {
    motorId: MOTORS[0].id,
    count: 1,
    ratio: 1,
    inertia: 4,
    currentLimit: 60,
    compression: 0.75,
    rate: 4,
    firmness: FIRST_BALL.firmness,
    durometer: 60,
    wrap: 60,
  },
};

type Range = { param: string; min: number; max: number };

/** Each number's name in a link and the limits of its slider, which also keep a link's values sane. */
export const SHOT_RANGES = {
  ballDiameter: { param: "bd", min: 2, max: 14 },
  ballWeight: { param: "bw", min: 0.05, max: 2 },
  ballInertia: { param: "bi", min: 0.3, max: 0.7 },
  wheelDiameter: { param: "wd", min: 2, max: 8 },
  rollerDiameter: { param: "rd", min: 1, max: 8 },
  rollerRatio: { param: "rr", min: 0.25, max: 3 },
  angle: { param: "a", min: 15, max: 85 },
  releaseHeight: { param: "rh", min: 4, max: 48 },
  goalHeight: { param: "gh", min: 12, max: 120 },
  goalDistance: { param: "gd", min: 2, max: 40 },
  goalOpening: { param: "go", min: 6, max: 72 },
  angleSpread: { param: "va", min: 0, max: 5 },
  speedSpread: { param: "vs", min: 0, max: 500 },
} as const satisfies Partial<Record<keyof ShotInputs, Range>>;

export const DRIVE_RANGES = {
  count: { param: "n", min: 1, max: 4 },
  ratio: { param: "gr", min: 0.25, max: 3 },
  inertia: { param: "moi", min: 0.5, max: 80 },
  currentLimit: { param: "cl", min: 10, max: 120 },
  compression: { param: "c", min: 0, max: 2.5 },
  rate: { param: "r", min: 1, max: 12 },
  firmness: { param: "bf", min: 1, max: 80 },
  durometer: { param: "duro", min: 30, max: 95 },
  wrap: { param: "w", min: 10, max: 180 },
} as const satisfies Partial<Record<keyof DriveInputs, Range>>;

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** A number from a link, kept inside its slider's limits. Undefined if missing or not a number. */
function readNumber(params: Params, { param, min, max }: Range) {
  const raw = first(params[param]);
  const value = raw === undefined || raw === "" ? NaN : Number(raw);
  if (!Number.isFinite(value)) return undefined;
  return Math.min(Math.max(value, min), max);
}

/** Reads settings from a link. Anything missing or nonsensical falls back to the default. */
export function parseSettings(params: Params): Settings {
  const shot = { ...DEFAULTS.shot };
  const drive = { ...DEFAULTS.drive };

  // A named ball sets its own size and weight first; explicit numbers then win.
  const ball = first(params.ball);
  const preset = BALLS.find((candidate) => candidate.id === ball);
  if (preset) {
    shot.ballId = preset.id;
    shot.ballDiameter = preset.diameter;
    shot.ballWeight = preset.weight;
    shot.ballInertia = preset.inertia;
    drive.firmness = preset.firmness;
  } else if (ball === CUSTOM_BALL) {
    shot.ballId = CUSTOM_BALL;
  }

  for (const key of Object.keys(SHOT_RANGES) as (keyof typeof SHOT_RANGES)[]) {
    shot[key] = readNumber(params, SHOT_RANGES[key]) ?? shot[key];
  }
  for (const key of Object.keys(
    DRIVE_RANGES,
  ) as (keyof typeof DRIVE_RANGES)[]) {
    drive[key] = readNumber(params, DRIVE_RANGES[key]) ?? drive[key];
  }
  drive.count = Math.round(drive.count);

  const shooter = first(params.shooter);
  if (shooter === "hood" || shooter === "roller") shot.shooterKind = shooter;
  const goal = first(params.goal);
  if (goal === "top" || goal === "side") shot.goalKind = goal;
  const motor = first(params.motor);
  if (MOTORS.some((candidate) => candidate.id === motor)) {
    drive.motorId = motor as string;
  }

  return { shot, drive };
}

/** The query string for a link that reopens the calculator with these settings. */
export function settingsQuery({ shot, drive }: Settings): string {
  const params = new URLSearchParams();
  // Sliders can leave values like 0.30000000000000004; a link does not need that.
  const tidy = (value: number) => String(Number(value.toFixed(3)));

  params.set("goal", shot.goalKind);
  params.set("shooter", shot.shooterKind);
  params.set("ball", shot.ballId);
  for (const key of Object.keys(SHOT_RANGES) as (keyof typeof SHOT_RANGES)[]) {
    params.set(SHOT_RANGES[key].param, tidy(shot[key]));
  }
  params.set("motor", drive.motorId);
  for (const key of Object.keys(
    DRIVE_RANGES,
  ) as (keyof typeof DRIVE_RANGES)[]) {
    params.set(DRIVE_RANGES[key].param, tidy(drive[key]));
  }
  return params.toString();
}
