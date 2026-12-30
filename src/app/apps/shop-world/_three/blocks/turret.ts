import { box, group, plate, put, rod, roller } from "../kit";
import { point, type BuildModel } from "./types";

/** Turret shooter: turns to aim, but takes one ball at a time. */
export const turret: BuildModel = () => {
  const turn = (knob: number) => -(knob - 0.5) * 1.4;
  const wheel = roller(0.42, 1.06, "#14253b", "#ffd4c4", 0, 2.6, -0.35);
  const head = group(rod(1.05, 0.2, "#ffc548", 0, 1.72, 0, "y", 10), wheel);
  for (const x of [-0.62, 0.62])
    head.add(plate([[0.8, 1.8], [0.8, 2.9], [0.2, 3.6], [-0.5, 3.4], [-0.8, 2.6], [-0.8, 1.8]], 0.14, "#e4572e", x, [[0, 2.1, 0.14]]));
  for (let i = 0; i < 5; i++) {
    const a = 0.1 + i * 0.3;
    const slat = box(1.12, 0.09, 0.4, i % 2 ? "#fff" : "#ffd4c4");
    head.add(put(slat, 0, 2.6 + Math.cos(a) * 1.3, -0.35 + Math.sin(a) * 1.3, a));
  }

  return {
    group: group(
      box(5.6, 0.3, 1.9, "#ffd4c4", 0, 0.15, 0),
      rod(0.95, 1.1, "#fff", 0, 0.85, 0, "y", 30),
      rod(1.15, 0.22, "#14253b", 0, 1.5, 0, "y", 30),
      head,
    ),
    move(t, knob) {
      head.rotation.y = turn(knob);
      wheel.rotation.x = t * 14;
    },
    path: () => [point(0, 1, 0.95), point(0, 1.2, 0.4), point(0, 2.4, 0.3), point(0, 3.3, 0.2), point(0, 3.6, -0.4)],
    shot: (knob) => ({ angle: 65, turn: turn(knob) }),
  };
};
