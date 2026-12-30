import { CanvasTexture, Mesh, MeshBasicMaterial, PlaneGeometry, type Group } from "three";
import type { BlockSlot } from "../../_lib/blocks";
import { fuse } from "../fuse";
import { box, font, group, put, rod } from "../kit";

/** Where each block's own zero point goes on the robot. */
export const SLOT_AT: Record<BlockSlot, readonly [x: number, y: number, z: number]> = {
  front: [0, 1, 3.1],
  middle: [0, 1, 0.42],
  rear: [0, 1, -2.68],
  sides: [0, 1, 0.2],
};
/** Width and depth of each place, for the pad that lights up while you drag. */
export const SLOT_SIZE: Record<BlockSlot, readonly [width: number, depth: number]> = {
  front: [5.6, 1.2],
  middle: [5.6, 4],
  rear: [5.6, 1.9],
  sides: [7, 1],
};

const BUMPER = "#2459aa";

function numberPlate() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 80;
  const pen = canvas.getContext("2d");
  if (pen) {
    pen.fillStyle = BUMPER;
    pen.fillRect(0, 0, 256, 80);
    pen.fillStyle = "#fff";
    pen.font = font(800, 74);
    pen.textAlign = "center";
    pen.fillText("930", 128, 66);
  }
  return new MeshBasicMaterial({ map: new CanvasTexture(canvas) });
}

/** The robot base every block snaps onto. Wait for fontReady() first, or the bumper numbers get the wrong font. */
export function buildBase(): Group {
  const base = group(box(6.9, 0.35, 7.3, "#b9c4cf", 0, 0.8, 0));
  for (let i = 0; i < 7; i++)
    for (let j = 0; j < 8; j++)
      base.add(rod(0.2, 0.18, "#d5dbe0", (i - 3) * 0.8, 1.03, (j - 3.5) * 0.825, "y", 16));
  for (const z of [-3.95, 3.95]) base.add(box(7.9, 0.95, 0.75, BUMPER, 0, 0.72, z));
  for (const x of [-3.75, 3.75]) base.add(box(0.75, 0.95, 7.15, BUMPER, x, 0.72, 0));
  for (const x of [-2.7, 2.7]) for (const z of [-2.9, 2.9]) base.add(rod(0.42, 0.4, "#20221f", x, 0.42, z));

  const plate = numberPlate();
  for (const [x, z, turn] of [[0, 4.35, 0], [0, -4.35, Math.PI], [4.15, 0, Math.PI / 2], [-4.15, 0, -Math.PI / 2]])
    base.add(put(new Mesh(new PlaneGeometry(2.4, 0.75), plate), x, 0.72, z, 0, turn));
  return fuse(base);
}
