// What every place in the world has in common.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, MeshLambertMaterial, type Object3D, type PerspectiveCamera, type Vector3 } from "three";
import { getBlock } from "../_lib/blocks";
import type { Start } from "./arrive";
import { buildBlock } from "./blocks";
import type { Gathering } from "./gather";
import { box, rod, share } from "./kit";
import type { Go } from "./view";

/** Something round a bear walks around. */
export type Obstacle = { x: number; z: number; radius: number };

/** Something to click. The bear walks to `at` first. */
export type Spot = {
  /** An invisible box around the thing. */
  target: Mesh;
  tip: string;
  go: Go;
  at: { x: number; z: number };
  /** From where you are "next to it" for the Enter key. */
  door: { x: number; z: number };
};

export type View = {
  /** What to look at: `follow` is how much the camera goes along with your bear, 0 to 1. */
  follow: number;
  y: number;
  z: number;
  far: number;
  /** How far away on a narrow screen, where the camera goes along with your bear all the way. */
  slimFar: number;
  yaw: number;
  pitch: number;
  /** Points that have to be on screen, if they fit. The camera steps back for them, from `nearest` up to `farthest`. */
  keep?: { points: Vector3[]; nearest: number; farthest: number };
};

/** A place that poses your bear in front of its own camera instead of letting it walk. */
export type Pose = {
  place(bear: Group): void;
  /** Aims the camera for a canvas of this size and a bear this tall, hat included. */
  aim(camera: PerspectiveCamera, width: number, height: number, top: number, seconds: number): void;
  /** Turns your bear, in radians. */
  turn(by: number): void;
  /** Where other people's bears stand here. Who doesn't fit stays out of sight. */
  guests: { x: number; z: number; turn: number }[];
};

export type Level = {
  root: Group;
  /** How far bears can walk. */
  bounds: { x: number; back: number; front: number };
  obstacles: Obstacle[];
  spots: Spot[];
  view: View;
  start: Start;
  /** How far from the middle of the screen things have a shadow. */
  shade: number;
  pose?: Pose;
  /** Where people stand who look at this, named as `gazes` does. Null when it isn't here, for example because of a filter. */
  gathering?(key: string): Gathering | null;
  /**
   * Every frame. `time` stands still for people who asked for less motion.
   * Returns whether something moved, apart from models that turn all day.
   */
  tick(time: number, seconds: number, lookX: number): boolean;
  dispose(): void;
};

const unseen = share(new MeshBasicMaterial({ visible: false }));

/** An invisible box that can be clicked. It is never drawn. */
export function target(w: number, h: number, d: number, x: number, y: number, z: number, turn = 0): Mesh {
  const mesh = new Mesh(new BoxGeometry(w, h, d), unseen);
  mesh.position.set(x, y, z);
  mesh.rotation.y = turn;
  mesh.visible = false;
  mesh.updateMatrixWorld();
  return mesh;
}

/** The light plaster of the walls. It glows a little, so pictures on it stay bright. */
const plaster = share(new MeshLambertMaterial({ color: "#fbf6ea", emissive: "#fbf6ea", emissiveIntensity: 0.15 }));

/** The inside of a room: a floor and a back wall. */
export function shell(width: number, depth: number, height: number, floor: string): Object3D[] {
  const z = -depth / 2;
  return [
    box(width, 1, depth, floor, 0, -0.5, 0),
    box(width, height, 0.5, plaster, 0, height / 2, z),
    box(width, 0.8, 0.62, "#14253b", 0, 0.4, z),
    box(width, 0.35, 0.7, "#ffc548", 0, height, z),
  ];
}

export type Pedestal = { group: Group; tick(time: number): void };

/** A block's model turning on a round stand. Null for a block that no longer exists. */
export function pedestal(blockId: string, x: number, z: number, scale: number, calm: boolean): Pedestal | null {
  const block = getBlock(blockId);
  const model = buildBlock(blockId);
  if (!block || !model) return null;
  const group = new Group();
  group.position.set(x, 0, z);
  group.add(rod(1.75, 1.1, "#fff", 0, 0.55, 0, "y", 36), rod(1.85, 0.16, "#ffc548", 0, 1.1, 0, "y", 36));
  const turntable = new Group();
  model.group.scale.setScalar(scale);
  model.group.position.set(0, 1.2, block.slot === "front" ? -0.6 : 0);
  turntable.add(model.group);
  group.add(turntable);
  const tick = (time: number) => {
    model.move(time, block.start);
    turntable.rotation.y = calm ? 0.5 : time * 0.35;
  };
  tick(0);
  return { group, tick };
}

/** From 0 to 1, fast at first and then gently to a stop. */
export const ease = (part: number) => 1 - (1 - Math.min(1, Math.max(0, part))) ** 3;
