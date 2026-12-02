// How the shooter throws the ball, and what wheel speed the shot needs. SI units.

import {
  ballEnergy,
  fly,
  type Ball,
  type Flight,
  type Goal,
  type Launch,
} from "./flight";

export type Shooter = {
  /**
   * "hood": one flywheel rolls the ball along a fixed curved plate.
   * "roller": the ball is pinched between the flywheel and a second, powered roller.
   */
  kind: "hood" | "roller";
  /** Metres. */
  wheelDiameter: number;
  /** Metres. Only used for "roller". */
  rollerDiameter: number;
  /** Roller RPM divided by flywheel RPM. Only used for "roller". */
  rollerRatio: number;
  /** Direction the ball leaves, radians above horizontal. */
  angle: number;
  /** Height of the ball's centre as it leaves, metres. */
  height: number;
};

/**
 * Surface speeds of whatever touches the ball on each side, for a flywheel turning
 * at `wheelSpeed` rad/s. A hood does not move, so its speed is zero.
 */
function surfaces(shooter: Shooter, wheelSpeed: number) {
  const wheel = (wheelSpeed * shooter.wheelDiameter) / 2;
  const other =
    shooter.kind === "roller"
      ? (wheelSpeed * shooter.rollerRatio * shooter.rollerDiameter) / 2
      : 0;
  return { wheel, other };
}

/**
 * The ball as it leaves, if it grips both surfaces without slipping. Its centre moves
 * at the average of the two surface speeds, and it spins from their difference. A
 * hooded shooter therefore throws at half the wheel's surface speed, with heavy backspin.
 */
export function launchAt(
  shooter: Shooter,
  ball: Ball,
  wheelSpeed: number,
): Launch {
  const { wheel, other } = surfaces(shooter, wheelSpeed);
  return {
    speed: (wheel + other) / 2,
    spin: (wheel - other) / ball.diameter,
    angle: shooter.angle,
    height: shooter.height,
  };
}

export type Solution =
  | {
      ok: false;
      /** Why no wheel speed works. */
      reason: "no-fit" | "under" | "unreachable";
    }
  | {
      ok: true;
      /** Flywheel speed that puts the ball through the middle of the opening, rad/s. */
      wheelSpeed: number;
      /** Slowest and fastest flywheel speeds that still score, rad/s. */
      slowest: number;
      fastest: number;
      launch: Launch;
      flight: Flight;
      /** Joules. */
      energy: number;
    };

/** Fastest ball the solver will consider, m/s (about 130 ft/s, beyond any FRC shooter). */
const TOP_BALL_SPEED = 40;

function bisect(low: number, high: number, isHigh: (value: number) => boolean) {
  for (let i = 0; i < 28; i++) {
    const middle = (low + high) / 2;
    if (isHigh(middle)) high = middle;
    else low = middle;
  }
  return (low + high) / 2;
}

/** Find the flywheel speed for this shot, and how far off it can be and still score. */
export function solveShot(ball: Ball, shooter: Shooter, goal: Goal): Solution {
  if (goal.opening <= ball.diameter) return { ok: false, reason: "no-fit" };

  // Ball speed is proportional to wheel speed, so one sample gives the limit.
  const top = TOP_BALL_SPEED / launchAt(shooter, ball, 1).speed;
  const shot = (wheelSpeed: number) =>
    fly(ball, launchAt(shooter, ball, wheelSpeed), goal);

  // More wheel speed always carries the ball further (or higher at the wall).
  if (shot(top).miss < 0) {
    const reason = shot(top).outcome === "under" ? "under" : "unreachable";
    return { ok: false, reason };
  }
  const wheelSpeed = bisect(0, top, (speed) => shot(speed).miss >= 0);
  const flight = shot(wheelSpeed);
  if (flight.outcome !== "made") {
    return {
      ok: false,
      reason: flight.outcome === "under" ? "under" : "unreachable",
    };
  }

  const made = (speed: number) => shot(speed).outcome === "made";
  const slowest = bisect(0, wheelSpeed, made);
  const fastest = bisect(wheelSpeed, top, (speed) => !made(speed));
  const launch = launchAt(shooter, ball, wheelSpeed);
  return {
    ok: true,
    wheelSpeed,
    slowest,
    fastest,
    launch,
    flight,
    energy: ballEnergy(ball, launch),
  };
}

/** The release angle with the most forgiving speed window, searched in 2° steps. */
export function mostForgivingAngle(ball: Ball, shooter: Shooter, goal: Goal) {
  let best: { angle: number; window: number } | null = null;
  for (let degrees = 20; degrees <= 84; degrees += 2) {
    const angle = (degrees * Math.PI) / 180;
    const solution = solveShot(ball, { ...shooter, angle }, goal);
    if (!solution.ok) continue;
    const window =
      (solution.fastest - solution.slowest) / (2 * solution.wheelSpeed);
    if (!best || window > best.window) best = { angle, window };
  }
  return best;
}

export type Spread = {
  /** One standard deviation of wheel speed, rad/s. */
  speed: number;
  /** One standard deviation of release angle, radians. */
  angle: number;
};

/** A small repeatable random number generator, so the picture does not flicker. */
function mulberry32(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Fire many shots, each a little off in wheel speed and release angle (bell-curve
 * noise), and count how many score. Returns every flight so some can be drawn.
 */
export function scatter(
  ball: Ball,
  shooter: Shooter,
  goal: Goal,
  wheelSpeed: number,
  spread: Spread,
  count: number,
) {
  const random = mulberry32(20260112);
  const normal = () => {
    const u = Math.max(random(), 1e-12);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * random());
  };
  const flights: Flight[] = [];
  let made = 0;
  for (let i = 0; i < count; i++) {
    const speed = wheelSpeed + spread.speed * normal();
    const angle = shooter.angle + spread.angle * normal();
    const flight = fly(
      ball,
      launchAt({ ...shooter, angle }, ball, speed),
      goal,
    );
    if (flight.outcome === "made") made++;
    flights.push(flight);
  }
  return { flights, made: made / count };
}
