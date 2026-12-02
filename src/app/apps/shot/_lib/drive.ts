// What it takes to spin the flywheel: motors, gearing, inertia and grip. SI units.

import type { Ball } from "./flight";
import type { Motor } from "./motors";
import type { Shooter } from "./shooter";

export type Drive = {
  motor: Motor;
  /** How many of that motor. */
  count: number;
  /** Flywheel speed divided by motor speed. Above 1 the wheel turns faster than the motor. */
  ratio: number;
  /** Moment of inertia of everything turning with the flywheel, kg·m². */
  inertia: number;
  /** Current limit per motor, amps. */
  currentLimit: number;
  /** How much smaller the gap is than the ball, metres. */
  compression: number;
  /** Force to squash the ball by one metre, N/m. */
  firmness: number;
  /** Friction coefficient between the wheel and the ball. */
  grip: number;
  /** How far around the flywheel the ball stays in contact, radians. Only used for a hood. */
  wrap: number;
  /** Balls per second the team wants to fire. */
  rate: number;
};

/** Share of motor torque that survives belts, bearings and the wheel pushing air. */
const EFFICIENCY = 0.9;
const VOLTS = 12;

export type DriveResult = {
  /** Speed to command, rad/s at the flywheel. Higher than the shot needs, because the wheel slows as the ball passes. */
  setpoint: number;
  /** Fraction of its speed the flywheel loses to each ball (0.06 is 6%). */
  dip: number;
  /** Fastest the flywheel can turn with these motors and gearing, rad/s. */
  topSpeed: number;
  /** topSpeed / setpoint - 1. Negative means it can never get there. */
  headroom: number;
  /** Seconds from rest to the setpoint. Infinity if it cannot get there. */
  spinUp: number;
  /** Seconds to win back the speed one ball took. */
  recovery: number;
  /** Flywheel speed as each ball of a burst at `rate` leaves, rad/s. */
  burst: number[];
  /** Friction available divided by friction needed. Below 1 the ball slips. */
  gripMargin: number;
  /** Newtons squeezing the ball at each contact. */
  squeeze: number;
  /** Average electrical power while firing at `rate`, watts. */
  power: number;
  /** Moment of inertia of the flywheel, kg·m². */
  inertia: number;
};

/** Torque at the flywheel shaft when it turns at `wheelSpeed`, N·m. */
function torqueAt(drive: Drive, wheelSpeed: number) {
  const { motor } = drive;
  const motorSpeed = wheelSpeed / drive.ratio;
  const free = (motor.freeSpeed * 2 * Math.PI) / 60;
  const unlimited = motor.stallTorque * (1 - motorSpeed / free);
  const perAmp = motor.stallTorque / (motor.stallCurrent - motor.freeCurrent);
  const limited = perAmp * (drive.currentLimit - motor.freeCurrent);
  const torque = Math.max(0, Math.min(unlimited, limited));
  return (torque * drive.count * EFFICIENCY) / drive.ratio;
}

/** Seconds for the flywheel to go from one speed to another at full effort. */
function timeBetween(drive: Drive, inertia: number, from: number, to: number) {
  if (to <= from) return 0;
  const dt = 0.0005;
  let speed = from;
  for (let step = 1; step <= 60000; step++) {
    const torque = torqueAt(drive, speed);
    if (torque <= 1e-9) return Infinity;
    speed += (torque / inertia) * dt;
    if (speed >= to) return step * dt;
  }
  return Infinity;
}

/**
 * Size the drive for a shot that needs the flywheel at `needed` rad/s as the ball leaves.
 *
 * The speed the wheel loses to each ball comes from conservation of angular momentum:
 * the friction that speeds the ball up is the same friction that slows the wheel down.
 */
export function solveDrive(
  drive: Drive,
  shooter: Shooter,
  ball: Ball,
  needed: number,
): DriveResult {
  const wheelRadius = shooter.wheelDiameter / 2;
  const ballRadius = ball.diameter / 2;
  const { inertia } = drive;

  // Per rad/s of flywheel: ball speed (a) and the rim speed of its spin (b).
  const otherRadius =
    shooter.kind === "roller"
      ? (shooter.rollerRatio * shooter.rollerDiameter) / 2
      : 0;
  const a = (wheelRadius + otherRadius) / 2;
  const b = (wheelRadius - otherRadius) / 2;
  // Friction impulse from the flywheel side and from the hood or roller side, per rad/s.
  const wheelImpulse = (ball.mass * (a + ball.inertia * b)) / 2;
  const otherImpulse = (ball.mass * (a - ball.inertia * b)) / 2;
  // A powered roller is geared to the same motors, so its share comes off the same flywheel.
  const load =
    (wheelImpulse * wheelRadius + otherImpulse * otherRadius) / inertia;

  const setpoint = needed * (1 + load);
  const dip = load / (1 + load);
  const topSpeed =
    ((drive.motor.freeSpeed * 2 * Math.PI) / 60) * drive.ratio * 0.97;
  const spinUp = timeBetween(drive, inertia, 0, setpoint);
  const recovery = timeBetween(drive, inertia, needed, setpoint);

  // A burst: each ball takes its share, then the motors get 1/rate seconds to recover.
  const burst: number[] = [];
  let speed = setpoint;
  const gap = 1 / drive.rate;
  for (let shot = 0; shot < 8; shot++) {
    speed /= 1 + load;
    burst.push(speed);
    const dt = 0.001;
    for (let t = 0; t < gap && speed < setpoint; t += dt) {
      speed = Math.min(
        setpoint,
        speed + (torqueAt(drive, speed) / inertia) * dt,
      );
    }
  }

  // Grip. The ball is squeezed like a spring, and friction is that squeeze times the
  // grip of the wheel. It has to deliver the whole impulse while the ball is in contact.
  const squeeze = drive.firmness * drive.compression;
  const ballSpeed = a * needed;
  // Hood: the arc the ball rolls around. Roller: the ball touches a wheel while its
  // centre is within (wheel radius + ball radius) of the wheel's centre, and each
  // side takes half the compression, which gives a chord of 2·√(c·(R + r)).
  const contactLength =
    shooter.kind === "hood"
      ? drive.wrap * (wheelRadius + ballRadius)
      : 2 * Math.sqrt(drive.compression * (wheelRadius + ballRadius));
  // The ball starts from rest, so on average it moves at half its exit speed.
  const contactTime = contactLength / (ballSpeed / 2);
  const frictionNeeded = (wheelImpulse * needed) / contactTime;
  const gripMargin =
    frictionNeeded > 0 ? (drive.grip * squeeze) / frictionNeeded : Infinity;

  // Energy the flywheel hands over per ball, made good by the motors.
  const perBall = 0.5 * inertia * (setpoint ** 2 - needed ** 2);
  const power = Math.min(
    (perBall * drive.rate) / EFFICIENCY,
    drive.count * drive.currentLimit * VOLTS,
  );

  return {
    setpoint,
    dip,
    topSpeed,
    headroom: topSpeed / setpoint - 1,
    spinUp,
    recovery,
    burst,
    gripMargin,
    squeeze,
    power,
    inertia,
  };
}
