import { box, group, plate, put, roller } from "../kit";
import { point, type BuildModel } from "./types";

/** Drum shooter: one wide spinning drum throws balls side by side under a hood that tilts. */
export const drum: BuildModel = () => {
  const sides = [-2.62, 2.62].map((x) =>
    plate(
      [[0.85, 0.3], [0.85, 2.3], [0.3, 3.1], [-0.5, 3.1], [-0.85, 2.5], [-0.85, 0.3]],
      0.16, "#e4572e", x, [[0, 1, 0.28], [0.35, 0.9, 0.12], [-0.35, 0.9, 0.12]],
    ),
  );
  const wheel = roller(0.62, 4.9, "#ffc548", "#fff3d0", 0, 2.2, -0.25);
  const feed = roller(0.28, 4.9, "#3a4a61", "#b9c4cf", 0, 1.1, 0.2);
  const flywheel = roller(0.75, 0.3, "#b9c4cf", "#20221f", 3.05, 2.2, -0.25);

  const hood = put(group(), 0, 2.2, -0.25);
  for (let i = 0; i < 6; i++) {
    const a = 0.15 + i * 0.24;
    const slat = box(5, 0.1, 0.42, i % 2 ? "#fff" : "#ffd4c4");
    hood.add(put(slat, 0, Math.cos(a) * 1.72, Math.sin(a) * 1.72, a));
  }
  for (const x of [-2.42, 2.42])
    hood.add(
      plate([[0.1, 1.7], [0.7, 1.58], [1.35, 1.05], [1.5, 0.6], [1.15, 0.45], [0.55, 1.1], [0.1, 1.25]], 0.12, "#14253b", x),
    );

  return {
    group: group(box(5.6, 0.3, 1.9, "#ffd4c4", 0, 0.15, 0), ...sides, wheel, feed, flywheel, hood),
    move(t, knob) {
      wheel.rotation.x = flywheel.rotation.x = t * 12;
      feed.rotation.x = -t * 9;
      hood.rotation.x = (0.5 - knob) * 0.5;
    },
    path: () => [
      point(0, 1.1, 0.95, 1.85),
      point(0, 1.5, 0.85, 1.85),
      point(0, 2.5, 0.85, 1.85),
      point(0, 3.25, 0.35, 1.85),
      point(0, 3.6, -0.4, 1.85),
    ],
    shot: (knob) => ({ angle: 50 + 30 * knob, turn: 0 }),
  };
};
