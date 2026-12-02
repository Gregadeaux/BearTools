// The flight of the ball. Everything in here is in SI units: metres, kilograms,
// seconds, radians. The page converts to inches and pounds at the edges.

export const GRAVITY = 9.80665;
/** Air at sea level, 15 °C, in kg/m³. */
export const AIR_DENSITY = 1.225;
/** Drag coefficient of a rough sphere well below the "drag crisis". */
export const DRAG_COEFFICIENT = 0.47;

export type Ball = {
  /** Metres. */
  diameter: number;
  /** Kilograms. */
  mass: number;
  /** Moment of inertia as a fraction of m·r²: 2/5 for a solid ball, 2/3 for a thin shell. */
  inertia: number;
};

export type Launch = {
  /** Speed of the ball's centre, m/s. */
  speed: number;
  /** Radians above horizontal. */
  angle: number;
  /** Backspin in rad/s. Negative is topspin. */
  spin: number;
  /** Height of the ball's centre when it leaves the shooter, metres. */
  height: number;
};

export type Goal = {
  /** "top": the ball drops in from above. "side": the ball flies through a window in a wall. */
  kind: "top" | "side";
  /** Horizontal distance from where the ball is released to the middle of the opening. */
  distance: number;
  /** Height of the opening (its rim for "top", its middle for "side"). */
  height: number;
  /** Width of the opening for "top", height of the window for "side". */
  opening: number;
};

export type Outcome = "made" | "short" | "long" | "low" | "high" | "under";

export type Flight = {
  /** [x, y] of the ball's centre, from release until it scores, misses or lands. */
  path: [number, number][];
  outcome: Outcome;
  /**
   * How far from the middle of the opening the ball crossed it, metres. Negative is
   * short or low. -Infinity if it never got there. A solver can steer by this.
   */
  miss: number;
  /** Highest point of the ball's centre. */
  apex: number;
  /** Seconds from release to the goal. */
  time: number;
  /** Angle of travel at the goal, radians below horizontal (negative if still rising). */
  entryAngle: number;
};

/**
 * Lift coefficient of a spinning ball, from the spin ratio S = r·ω / v.
 *
 * Sawicki, Hubbard and Stronge (2003), fitted to baseballs: 1.5·S below S = 0.1,
 * then 0.09 + 0.6·S. Measurements only back that up to about S = 0.5, and a hooded
 * shooter spins the ball harder than that, so the value is held flat from there.
 */
export function liftCoefficient(spinRatio: number) {
  const s = Math.min(Math.abs(spinRatio), 0.5);
  return Math.sign(spinRatio) * (s < 0.1 ? 1.5 * s : 0.09 + 0.6 * s);
}

type State = [x: number, y: number, vx: number, vy: number];

/** Fly one ball. Gravity, air drag and the Magnus lift from its spin, stepped with RK4. */
export function fly(ball: Ball, launch: Launch, goal: Goal): Flight {
  const radius = ball.diameter / 2;
  const area = Math.PI * radius * radius;
  const k = (0.5 * AIR_DENSITY * area) / ball.mass;

  const derivative = ([, , vx, vy]: State): State => {
    const speed = Math.hypot(vx, vy);
    if (speed < 1e-9) return [vx, vy, 0, -GRAVITY];
    const lift = liftCoefficient((radius * launch.spin) / speed);
    // Drag pushes against the motion; lift pushes at a right angle to it (up, for backspin).
    const ax = k * speed * (-DRAG_COEFFICIENT * vx - lift * vy);
    const ay = k * speed * (-DRAG_COEFFICIENT * vy + lift * vx) - GRAVITY;
    return [vx, vy, ax, ay];
  };
  const add = (s: State, d: State, h: number): State => [
    s[0] + d[0] * h,
    s[1] + d[1] * h,
    s[2] + d[2] * h,
    s[3] + d[3] * h,
  ];

  const dt = 0.004;
  // Twenty seconds: longer than any ball this page allows can stay in the air.
  const STEPS = 5000;
  let state: State = [
    0,
    launch.height,
    launch.speed * Math.cos(launch.angle),
    launch.speed * Math.sin(launch.angle),
  ];
  const path: [number, number][] = [[state[0], state[1]]];
  let apex = state[1];
  const clear = goal.opening / 2 - radius;
  const end = (
    outcome: Outcome,
    miss: number,
    time: number,
    s: State,
  ): Flight => ({
    path,
    outcome,
    miss,
    apex,
    time,
    entryAngle: Math.atan2(-s[3], s[2]),
  });

  for (let step = 1; step <= STEPS; step++) {
    const k1 = derivative(state);
    const k2 = derivative(add(state, k1, dt / 2));
    const k3 = derivative(add(state, k2, dt / 2));
    const k4 = derivative(add(state, k3, dt));
    const next: State = [
      state[0] + (dt / 6) * (k1[0] + 2 * k2[0] + 2 * k3[0] + k4[0]),
      state[1] + (dt / 6) * (k1[1] + 2 * k2[1] + 2 * k3[1] + k4[1]),
      state[2] + (dt / 6) * (k1[2] + 2 * k2[2] + 2 * k3[2] + k4[2]),
      state[3] + (dt / 6) * (k1[3] + 2 * k2[3] + 2 * k3[3] + k4[3]),
    ];
    const time = step * dt;
    apex = Math.max(apex, next[1]);
    /** The point a fraction f of the way through this step. */
    const at = (f: number): State => [
      state[0] + (next[0] - state[0]) * f,
      state[1] + (next[1] - state[1]) * f,
      state[2] + (next[2] - state[2]) * f,
      state[3] + (next[3] - state[3]) * f,
    ];

    if (goal.kind === "top") {
      // Rising through the rim's height while already under the opening: it hits the goal from below.
      if (state[1] < goal.height && next[1] >= goal.height) {
        const hit = at((goal.height - state[1]) / (next[1] - state[1]));
        if (Math.abs(hit[0] - goal.distance) < goal.opening / 2 + radius) {
          path.push([hit[0], hit[1]]);
          return end("under", -Infinity, time, hit);
        }
      }
      // Falling through the rim's height: in, short or long.
      if (state[1] >= goal.height && next[1] < goal.height) {
        const hit = at((state[1] - goal.height) / (state[1] - next[1]));
        const miss = hit[0] - goal.distance;
        path.push([hit[0], hit[1]]);
        if (Math.abs(miss) <= clear) return end("made", miss, time, hit);
        if (miss < 0) return end("short", miss, time, hit);
        // A long shot keeps flying so the picture shows where it lands.
        const rest = fly(ball, launch, { ...goal, height: -1 });
        return { ...rest, outcome: "long", miss, apex, time };
      }
    } else if (state[0] < goal.distance && next[0] >= goal.distance) {
      const hit = at((goal.distance - state[0]) / (next[0] - state[0]));
      const miss = hit[1] - goal.height;
      path.push([hit[0], hit[1]]);
      const outcome =
        Math.abs(miss) <= clear ? "made" : miss < 0 ? "low" : "high";
      return end(outcome, miss, time, hit);
    }

    if (next[1] <= radius && next[3] < 0) {
      // Landed.
      path.push([next[0], next[1]]);
      return end("short", -Infinity, time, next);
    }
    state = next;
    if (step % 3 === 0) path.push([state[0], state[1]]);
  }
  return end("short", -Infinity, STEPS * dt, state);
}

/** Energy the ball carries as it leaves: moving plus spinning, joules. */
export function ballEnergy(ball: Ball, launch: Pick<Launch, "speed" | "spin">) {
  const radius = ball.diameter / 2;
  return (
    0.5 * ball.mass * launch.speed ** 2 +
    0.5 * ball.inertia * ball.mass * radius ** 2 * launch.spin ** 2
  );
}
