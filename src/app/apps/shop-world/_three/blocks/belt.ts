import { BoxGeometry, Mesh } from "three";
import { box, group, mat, rod } from "../kit";
import { point, type BuildModel } from "./types";

const TICKS = 8;
const TICK_GAP = 0.45;

/** Belt floor: six belts carry the balls back side by side. */
export const belt: BuildModel = () => {
  const lanes = Array.from({ length: 6 }, (_, i) => -2.05 + i * 0.82);
  const belts = lanes.map((x) => box(0.56, 0.36, 3.8, "#3a4a61", x, 0.5, 0));
  // One row of ticks is one group, so a row moves in one go.
  const rows = Array.from({ length: TICKS }, () =>
    group(
      ...lanes.map((x) => {
        const tick = new Mesh(new BoxGeometry(0.5, 0.05, 0.09), mat("#ffe4a3"));
        tick.position.set(x, 0.72, 0);
        return tick;
      }),
    ),
  );

  return {
    group: group(
      box(5.6, 0.3, 4, "#c7e9d9", 0, 0.15, 0),
      ...[-2.65, 2.65].map((x) => box(0.16, 1, 3.9, "#8fd3bb", x, 0.75, 0)),
      ...[-1.75, 1.75].map((z) => rod(0.17, 5, "#ffc548", 0, 0.47, z)),
      ...belts,
      ...rows,
    ),
    move(t, knob) {
      rows.forEach((row, i) => {
        row.position.z = 1.8 - ((i * TICK_GAP + t * (0.8 + knob * 2.4)) % (TICKS * TICK_GAP));
      });
    },
    path: () => [point(0, 1.22, 2, 1.85), point(0, 1.22, 0, 1.85), point(0, 1.22, -2, 1.85)],
  };
};
