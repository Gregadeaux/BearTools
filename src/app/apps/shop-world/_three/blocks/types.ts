import type { Group } from "three";

/** A point on the way a ball takes, inside the block. `spread`: how far to either side balls may be there. */
export type PathPoint = { x: number; y: number; z: number; spread: number };

/**
 * A block's model. This shape is what lets blocks snap together.
 * 1 unit is 4 inches. y is up and y = 0 is the deck. z points to the front of the robot.
 */
export type BlockModel = {
  group: Group;
  /** Poses the moving parts, always the same for the same `t` and `knob`. `t` is in seconds, `knob` is the slider from 0 to 1. Called every frame, so make nothing new in here. */
  move(t: number, knob: number): void;
  /**
   * The way a ball takes through it, from where it comes in to where it leaves.
   * A sentence instead means balls can't get through right now, and why.
   * Leave it out for blocks that don't touch balls.
   */
  path?(knob: number): PathPoint[] | string;
  /** Shooters only. How balls leave: degrees above level, and radians turned to the left. */
  shot?(knob: number): { angle: number; turn: number };
};

export type BuildModel = () => BlockModel;

export const point = (x: number, y: number, z: number, spread = 0): PathPoint => ({ x, y, z, spread });
