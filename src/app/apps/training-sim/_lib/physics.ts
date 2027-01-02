// A swerve robot as a rigid body on four driven wheels, and what happens when it hits something.
// The body is solved flat, with its height and weight on the wheels on the side. Runs at 1000 steps a second.
import { BUMPER, CHASSIS, ELECTRICAL, MOTOR, STEER, STICKS, VELOCITY_CONTROL, WHEEL } from "./drive-config";
import { FIELD, ground, OBSTACLES } from "./field";
import { clamp, wrap, type Vec } from "./math";

export const STEP = 0.001;
const GRAVITY = 9.81;
/** Ride on the tread and frame: how stiff and how damped the height is. */
const RIDE = { stiffness: 90000, damping: 2400 };

/** What the code asks the chassis to do: field-relative m/s and rad/s, or wheels in an X. */
export type Command = { vx: number; vy: number; omega: number; lock: boolean };

export type Module = {
  /** From the robot's center, in the robot's own frame: x forward, y left. */
  x: number;
  y: number;
  angle: number;
  steerSpeed: number;
  /** Wheel rotation, rad/s. */
  spin: number;
  targetAngle: number;
  targetSpeed: number;
  /** Amps in the motor. */
  current: number;
  /** How fast the tread slides over the carpet, m/s. */
  slip: number;
  /** Newtons on the carpet. */
  load: number;
};

export type Robot = {
  x: number;
  y: number;
  heading: number;
  vx: number;
  vy: number;
  omega: number;
  z: number;
  vz: number;
  pitch: number;
  roll: number;
  modules: Module[];
  volts: number;
  /** Sum of outside forces this step, and their turning effect. */
  push: { x: number; y: number; torque: number };
  /** Tire force of the last steps, smoothed, in the robot's frame. Shifts the weight. */
  tire: Vec;
};

export function makeRobot(at: { x: number; y: number; heading: number }): Robot {
  const d = CHASSIS.wheelOffset;
  return {
    ...at, vx: 0, vy: 0, omega: 0, z: ground(at).height, vz: 0, pitch: 0, roll: 0,
    modules: [[d, d], [d, -d], [-d, d], [-d, -d]].map(([x, y]) => ({
      x, y, angle: 0, steerSpeed: 0, spin: 0, targetAngle: 0, targetSpeed: 0, current: 0, slip: 0,
      load: (CHASSIS.mass * GRAVITY) / 4,
    })),
    volts: ELECTRICAL.restVolts,
    push: { x: 0, y: 0, torque: 0 }, tire: { x: 0, y: 0 },
  };
}

/** Swerve kinematics as team code does it: field-relative, slowed together if a wheel can't keep up, shortest turn. */
export function command(robot: Robot, want: Command) {
  const cos = Math.cos(robot.heading);
  const sin = Math.sin(robot.heading);
  const vx = want.vx * cos + want.vy * sin;
  const vy = -want.vx * sin + want.vy * cos;
  const wheels = robot.modules.map((module) => ({ x: vx - want.omega * module.y, y: vy + want.omega * module.x }));
  const fastest = Math.max(...wheels.map((wheel) => Math.hypot(wheel.x, wheel.y)));
  const scale = Math.min(1, STICKS.speed / fastest);
  robot.modules.forEach((module, i) => {
    const speed = Math.hypot(wheels[i].x, wheels[i].y) * scale;
    if (want.lock || speed < 0.02) {
      module.targetSpeed = 0;
      if (want.lock) module.targetAngle = nearest(Math.atan2(module.y, module.x), module.angle).angle;
      return;
    }
    const turn = nearest(Math.atan2(wheels[i].y, wheels[i].x), module.angle);
    module.targetAngle = turn.angle;
    module.targetSpeed = speed * turn.direction;
  });
}

/** A wheel can also run backwards, so it never has to turn more than a quarter turn. */
function nearest(angle: number, now: number) {
  const error = wrap(angle - now);
  if (Math.abs(error) <= Math.PI / 2) return { angle: now + error, direction: 1 };
  return { angle: now + wrap(error + Math.PI), direction: -1 };
}

/** Adds the forces of the wheels, then moves the robot. Contact forces must already be in `push`. */
export function step(robot: Robot, dt: number) {
  const { modules } = robot;
  const cos = Math.cos(robot.heading);
  const sin = Math.sin(robot.heading);
  const bodyVx = robot.vx * cos + robot.vy * sin;
  const bodyVy = -robot.vx * sin + robot.vy * cos;

  let height = 0;
  const grounds = modules.map((module) => {
    const under = ground({ x: robot.x + module.x * cos - module.y * sin, y: robot.y + module.x * sin + module.y * cos });
    height += under.height / 4;
    return under;
  });
  const rise = robot.vx * (grounds.reduce((sum, one) => sum + one.slope, 0) / 4);
  const weight = Math.max(0, CHASSIS.mass * GRAVITY + RIDE.stiffness * (height - robot.z) + RIDE.damping * (rise - robot.vz));
  robot.vz += (weight / CHASSIS.mass - GRAVITY) * dt;
  robot.z += robot.vz * dt;

  let fx = 0;
  let fy = 0;
  let torque = 0;
  let slopeForce = 0;
  let amps = 0;
  const lever = CHASSIS.gravityHeight / (4 * CHASSIS.wheelOffset ** 2);

  modules.forEach((module, i) => {
    const shift = (robot.tire.x * module.x + robot.tire.y * module.y) * lever;
    module.load = weight > 0 ? Math.max(0, weight / 4 - shift) : 0;
    slopeForce -= module.load * grounds[i].slope;

    const error = module.targetAngle - module.angle;
    const wantSteer = clamp(error * STEER.gain, -STEER.maxSpeed, STEER.maxSpeed);
    const change = STEER.maxAcceleration * dt;
    module.steerSpeed += clamp(wantSteer - module.steerSpeed, -change, change);
    module.angle += module.steerSpeed * dt;

    // The wanted speed shrinks while the wheel still points the wrong way, as our robot code does it.
    const wantSpin = (module.targetSpeed * Math.max(0, Math.cos(error))) / WHEEL.radius;
    const { kS, kV, kP } = VELOCITY_CONTROL;
    const wanted = kS * Math.sign(wantSpin) + (kV * wantSpin + kP * (wantSpin - module.spin)) / (2 * Math.PI);
    const back = module.spin * WHEEL.ratio * MOTOR.ke;
    let current = (clamp(wanted, -robot.volts, robot.volts) - back) / MOTOR.resistance;
    // With nothing asked the motor brakes by shorting itself, and the current limit doesn't reach that. So the wheels skid.
    if (module.targetSpeed === 0) current = -back / MOTOR.resistance;
    else current = clamp(current, -WHEEL.currentLimit, WHEEL.currentLimit);
    // The battery only supplies what the motor turns into heat and motion, so a stalled wheel draws little from it.
    const drawn = (amount: number) => (amount * (amount * MOTOR.resistance + back)) / robot.volts;
    if (drawn(current) > ELECTRICAL.supplyLimit) current *= ELECTRICAL.supplyLimit / drawn(current);
    module.current = current;
    amps += drawn(current);
    // The losses in the gears work against the motor when it drives, and help it when it brakes.
    const losses = current * module.spin < 0 ? 1 / WHEEL.efficiency : WHEEL.efficiency;
    const drive = MOTOR.kt * current * WHEEL.ratio * losses - WHEEL.drag * Math.tanh(module.spin);

    const c = Math.cos(module.angle);
    const s = Math.sin(module.angle);
    const wheelVx = bodyVx - robot.omega * module.y;
    const wheelVy = bodyVy + robot.omega * module.x;
    const slideAlong = module.spin * WHEEL.radius - (wheelVx * c + wheelVy * s);
    const slideAcross = -(-wheelVx * s + wheelVy * c);
    const slide = Math.hypot(slideAlong, slideAcross);
    module.slip = slide;
    const worn = 1 - (1 - WHEEL.slidingShare) * clamp((slide - 0.3) / 1, 0, 1);
    const most = WHEEL.grip * module.load * worn;
    const rolling = Math.min(1, (Math.abs(module.spin) * WHEEL.radius) / WHEEL.rollsAt);
    const easy = WHEEL.holdSpeed + (WHEEL.slipSpeed - WHEEL.holdSpeed) * rolling;
    const hold = Math.tanh(slide / easy);
    const steady = slide > 1e-6 ? hold / slide : 1 / easy;
    const across = most * steady * slideAcross;

    // The wheel is light and the tread stiff, so the pull is taken at the end of the step: what it is now, plus what it gains
    // while the wheel changes speed. Leaving that gain out of the robot's push would make the robot kilograms heavier.
    const straight = slide > 1e-6 ? (slideAlong / slide) ** 2 : 1;
    const stiff = most * (straight * ((1 - hold ** 2) / easy) + (1 - straight) * steady);
    const now = most * steady * slideAlong;
    const faster = ((drive - now * WHEEL.radius) * dt) / (WHEEL.inertia + dt * stiff * WHEEL.radius ** 2);
    module.spin += faster;
    const along = now + stiff * faster * WHEEL.radius;

    const x = along * c - across * s;
    const y = along * s + across * c;
    fx += x;
    fy += y;
    torque += module.x * y - module.y * x;
  });

  const blend = dt / 0.03;
  robot.tire.x += (fx - robot.tire.x) * blend;
  robot.tire.y += (fy - robot.tire.y) * blend;
  robot.volts += (Math.max(6, ELECTRICAL.restVolts - amps * ELECTRICAL.resistance) - robot.volts) * (dt / 0.005);

  robot.vx += ((fx * cos - fy * sin + slopeForce + robot.push.x) / CHASSIS.mass) * dt;
  robot.vy += ((fx * sin + fy * cos + robot.push.y) / CHASSIS.mass) * dt;
  robot.omega += ((torque + robot.push.torque) / CHASSIS.inertia) * dt;
  robot.x += robot.vx * dt;
  robot.y += robot.vy * dt;
  robot.heading = wrap(robot.heading + robot.omega * dt);

  // Tilt only matters to the eye: follow the wheels on the ground, and lean a little when accelerating.
  const [fl, fr, bl, br] = grounds.map((one) => one.height);
  const span = 4 * CHASSIS.wheelOffset;
  const settle = dt / 0.06;
  robot.pitch += ((fl + fr - bl - br) / span + robot.tire.x * 0.00004 - robot.pitch) * settle;
  robot.roll += ((fl + bl - fr - br) / span + robot.tire.y * 0.00004 - robot.roll) * settle;
  robot.push.x = robot.push.y = robot.push.torque = 0;
}

export function corners(robot: { x: number; y: number; heading: number }, half = CHASSIS.half): Vec[] {
  const c = Math.cos(robot.heading) * half;
  const s = Math.sin(robot.heading) * half;
  return [
    { x: robot.x + c - s, y: robot.y + s + c },
    { x: robot.x - c - s, y: robot.y - s + c },
    { x: robot.x - c + s, y: robot.y - s - c },
    { x: robot.x + c + s, y: robot.y + s - c },
  ];
}

function pushAt(robot: Robot, at: Vec, fx: number, fy: number) {
  robot.push.x += fx;
  robot.push.y += fy;
  robot.push.torque += (at.x - robot.x) * fy - (at.y - robot.y) * fx;
}

const speedAt = (robot: Robot, at: Vec): Vec => ({
  x: robot.vx - robot.omega * (at.y - robot.y),
  y: robot.vy + robot.omega * (at.x - robot.x),
});

/** Squashed foam between `a` and either robot `b` or something fixed. `n` points from a to b. Returns newtons. */
function squash(a: Robot, b: Robot | null, at: Vec, n: Vec, depth: number, share: number): number {
  const va = speedAt(a, at);
  const vb = b ? speedAt(b, at) : { x: 0, y: 0 };
  const rx = va.x - vb.x;
  const ry = va.y - vb.y;
  const closing = rx * n.x + ry * n.y;
  const sliding = -rx * n.y + ry * n.x;
  const mass = b ? CHASSIS.mass / 2 : CHASSIS.mass;
  const flat = Math.max(0, depth - BUMPER.foam);
  const harder = 1 + (Math.sqrt(BUMPER.wood) - 1) * Math.min(1, flat / 0.01);
  const damping = 2 * BUMPER.damping * Math.sqrt(BUMPER.stiffness * mass) * harder;
  const normal = Math.max(0, BUMPER.stiffness * (depth + BUMPER.wood * flat) + damping * closing) * share;
  const rub = (b ? BUMPER.friction : BUMPER.wallFriction) * normal * Math.tanh(sliding / 0.15);
  const fx = -normal * n.x + rub * n.y;
  const fy = -normal * n.y - rub * n.x;
  pushAt(a, at, fx, fy);
  if (b) pushAt(b, at, -fx, -fy);
  return normal;
}

type Shape = { x: number; y: number; axes: Vec[]; hx: number; hy: number; points: Vec[] };

const robotShape = (robot: Robot): Shape => {
  const c = Math.cos(robot.heading);
  const s = Math.sin(robot.heading);
  return { x: robot.x, y: robot.y, axes: [{ x: c, y: s }, { x: -s, y: c }], hx: CHASSIS.half, hy: CHASSIS.half, points: corners(robot) };
};

const fixedShapes: Shape[] = OBSTACLES.map((box) => ({
  x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2, axes: [{ x: 1, y: 0 }, { x: 0, y: 1 }],
  hx: (box.x1 - box.x0) / 2, hy: (box.y1 - box.y0) / 2,
  points: [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }],
}));

const reach = (shape: Shape, n: Vec) =>
  Math.abs(shape.axes[0].x * n.x + shape.axes[0].y * n.y) * shape.hx +
  Math.abs(shape.axes[1].x * n.x + shape.axes[1].y * n.y) * shape.hy;

/** Finds where two boxes overlap (separating axes), and pushes them apart there. Returns newtons. */
function touch(a: Robot, shapeA: Shape, b: Robot | null, shapeB: Shape): number {
  const dx = shapeB.x - shapeA.x;
  const dy = shapeB.y - shapeA.y;
  let best = Infinity;
  let n: Vec = { x: 1, y: 0 };
  for (const axis of [...shapeA.axes, ...shapeB.axes]) {
    const apart = dx * axis.x + dy * axis.y;
    const overlap = reach(shapeA, axis) + reach(shapeB, axis) - Math.abs(apart);
    if (overlap <= 0) return 0;
    if (overlap < best - 1e-6) {
      best = overlap;
      n = apart >= 0 ? axis : { x: -axis.x, y: -axis.y };
    }
  }
  const faceA = shapeA.x * n.x + shapeA.y * n.y + reach(shapeA, n);
  const faceB = shapeB.x * n.x + shapeB.y * n.y - reach(shapeB, n);
  const inside = (p: Vec, shape: Shape) =>
    Math.abs((p.x - shape.x) * shape.axes[0].x + (p.y - shape.y) * shape.axes[0].y) <= shape.hx + 1e-6 &&
    Math.abs((p.x - shape.x) * shape.axes[1].x + (p.y - shape.y) * shape.axes[1].y) <= shape.hy + 1e-6;
  const points = [
    ...shapeA.points.filter((p) => inside(p, shapeB)).map((at) => ({ at, depth: at.x * n.x + at.y * n.y - faceB })),
    ...shapeB.points.filter((p) => inside(p, shapeA)).map((at) => ({ at, depth: faceA - (at.x * n.x + at.y * n.y) })),
  ];
  if (points.length === 0) points.push({ at: { x: (shapeA.x + shapeB.x) / 2, y: (shapeA.y + shapeB.y) / 2 }, depth: best });
  return points.reduce((sum, { at, depth }) => sum + squash(a, b, at, n, Math.max(0, depth), 1 / points.length), 0);
}

export function hitRobots(a: Robot, b: Robot): number {
  if (Math.hypot(a.x - b.x, a.y - b.y) > CHASSIS.half * 2.9) return 0;
  return touch(a, robotShape(a), b, robotShape(b));
}

/** The guardrails, alliance walls and everything standing on the field. Returns newtons. */
export function hitField(robot: Robot): number {
  let force = 0;
  const shape = robotShape(robot);
  for (const at of shape.points) {
    if (at.x < 0) force += squash(robot, null, at, { x: -1, y: 0 }, -at.x, 0.5);
    if (at.x > FIELD.length) force += squash(robot, null, at, { x: 1, y: 0 }, at.x - FIELD.length, 0.5);
    if (at.y < 0) force += squash(robot, null, at, { x: 0, y: -1 }, -at.y, 0.5);
    if (at.y > FIELD.width) force += squash(robot, null, at, { x: 0, y: 1 }, at.y - FIELD.width, 0.5);
  }
  const size = CHASSIS.half * 1.45;
  for (const fixed of fixedShapes) {
    if (Math.abs(fixed.x - robot.x) > fixed.hx + size || Math.abs(fixed.y - robot.y) > fixed.hy + size) continue;
    force += touch(robot, shape, null, fixed);
  }
  return force;
}
