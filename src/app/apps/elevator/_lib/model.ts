// The geometry of a telescoping elevator, in inches. Pure functions, no React.
//
// Vocabulary used here:
//   frame    a rectangle of tube. Frame 0 is bolted to the robot; the rest slide.
//   carriage the plate that rides on the last frame and carries the mechanism.
//   joint    one sliding connection: frame-on-frame, or carriage-on-frame.
//   overlap  how much of a frame is still inside the frame below it.

export type Rigging = "cascade" | "continuous";

export type ElevatorInput = {
  /** Height above the floor that the reach point must get to. */
  goal: number;
  /** Sliding frames, not counting the fixed one or the carriage. 0 = carriage on a fixed frame. */
  movingFrames: number;
  /** Length of every frame's upright tube. */
  frameLength: number;
  /** Distance between the carriage's top and bottom bearings. */
  carriageHeight: number;
  /** Where the point that must reach the goal sits, measured up from the carriage's bottom edge. */
  reachOffset: number;
  /** Bottom of the fixed frame above the floor. */
  baseHeight: number;
  /** Least overlap a frame may have with the one below it, at full extension. */
  minOverlap: number;
  rigging: Rigging;
};

export type ElevatorResult = {
  reaches: boolean;
  /** The goal is lower than the reach point can go. */
  belowRange: boolean;
  lowestReach: number;
  highestReach: number;
  /** Positive: travel left over at the goal. Negative: how far short it falls. */
  margin: number;
  /** Top of the elevator when fully down. */
  stowedHeight: number;
  /**
   * The smallest frame-on-frame overlap when the reach point is at the goal.
   * When the goal is out of reach this is what the overlap would have to be, and can be negative.
   * Null when there are no sliding frames.
   */
  overlapAtGoal: number | null;
  /** How far each joint has slid in the pose being drawn. The last entry is the carriage. */
  jointTravel: number[];
  /** The reach point's height in the pose being drawn: the goal if reachable, else the nearest limit. */
  poseReach: number;
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** How far each joint can slide. Frames first, carriage last. */
function jointLimits(input: ElevatorInput): number[] {
  const frame = Math.max(input.frameLength - input.minOverlap, 0);
  const carriage = Math.max(input.frameLength - input.carriageHeight, 0);
  const limits = [...Array<number>(input.movingFrames).fill(frame), carriage];

  // Cascade rigging ties the joints together: each moves exactly as far as the
  // others, so the shortest one stops them all.
  if (input.rigging === "cascade") {
    const shortest = Math.min(...limits);
    return limits.map(() => shortest);
  }
  return limits;
}

/** Splits a total travel across the joints the way the rigging would. */
function distribute(total: number, limits: number[], rigging: Rigging) {
  if (rigging === "cascade") {
    return limits.map(() => total / limits.length);
  }
  // Continuous rigging pulls on everything at once and the easiest joint moves
  // first. That is normally the carriage, then each frame from the top down.
  const travel = limits.map(() => 0);
  let remaining = total;
  for (let joint = limits.length - 1; joint >= 0; joint--) {
    travel[joint] = clamp(remaining, 0, limits[joint]);
    remaining -= travel[joint];
  }
  return travel;
}

export function solveElevator(input: ElevatorInput): ElevatorResult {
  const limits = jointLimits(input);
  const maxTravel = limits.reduce((sum, limit) => sum + limit, 0);
  const lowestReach = input.baseHeight + input.reachOffset;
  const highestReach = lowestReach + maxTravel;
  const needed = input.goal - lowestReach;

  const belowRange = needed < 0;
  const reaches = !belowRange && needed <= maxTravel;
  const poseTravel = clamp(needed, 0, maxTravel);
  const jointTravel = distribute(poseTravel, limits, input.rigging);

  let overlapAtGoal: number | null = null;
  if (input.movingFrames > 0) {
    if (reaches || belowRange) {
      const frameTravel = jointTravel.slice(0, input.movingFrames);
      overlapAtGoal = input.frameLength - Math.max(...frameTravel);
    } else if (input.rigging === "cascade") {
      overlapAtGoal = input.frameLength - needed / limits.length;
    } else {
      // Everything is at its limit; the shortfall would have to come out of the frames' overlap.
      const shortfall = needed - maxTravel;
      overlapAtGoal = input.minOverlap - shortfall / input.movingFrames;
    }
  }

  const carriageTop =
    input.baseHeight + Math.max(input.carriageHeight, input.reachOffset);

  return {
    reaches,
    belowRange,
    lowestReach,
    highestReach,
    margin: belowRange ? needed : maxTravel - needed,
    stowedHeight: Math.max(input.baseHeight + input.frameLength, carriageTop),
    overlapAtGoal,
    jointTravel,
    poseReach: lowestReach + poseTravel,
  };
}

/** Bottom edge of each frame above the floor, then the carriage's, for a set of joint travels. */
export function bottoms(baseHeight: number, jointTravel: number[]): number[] {
  const result = [baseHeight];
  for (const travel of jointTravel) {
    result.push(result[result.length - 1] + travel);
  }
  return result;
}
