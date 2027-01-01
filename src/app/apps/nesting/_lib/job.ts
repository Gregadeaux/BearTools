import type { Pose, Shape } from "./shape";

/** What the page asks the nesting worker, and what it answers. All lengths are in mm. */

/** How parts may be turned. "half" keeps the grain of the material in the same direction. */
export type Turning = "any" | "quarter" | "half";

export type NestPart = { id: string; shape: Shape; quantity: number };

export type NestJob = {
  parts: NestPart[];
  sheet: { length: number; width: number };
  /** Kept empty around the edge of the sheet. */
  margin: number;
  /** The smallest distance between two parts. */
  gap: number;
  turning: Turning;
  /** Lets straight edges of two parts lie on each other, to be cut once. */
  shareCuts: boolean;
  /** Lets small parts go in the holes of large ones. */
  useHoles: boolean;
};

export type Placement = { partId: string; pose: Pose };

export type NestSheet = {
  placements: Placement[];
  /** How much of the sheet's length is used, from its start to the far edge of the last part. */
  used: number;
};

export type NestResult = {
  sheets: NestSheet[];
  /** Parts that don't fit on an empty sheet, whichever way they are turned. */
  tooBig: string[];
  /** The length of cuts that two parts share. */
  shared: number;
};

export type WorkerAnswer = {
  result: NestResult;
  /** How many arrangements have been tried. */
  tried: number;
  /** The time is up. */
  done: boolean;
  /** No better arrangement is possible, so more time won't help. */
  finished: boolean;
};
