import { box, group, plate, rod, roller } from "../kit";
import { point, type BuildModel } from "./types";

/** Sliding intake: the whole arm slides out over the bumper and a big roller pulls balls in. */
export const slide: BuildModel = () => {
  const arm = group();
  for (const x of [-2.62, 2.62]) {
    arm.add(
      plate(
        [[-0.5, 0.55], [2.1, 0.55], [3.05, -0.45], [2.75, -0.75], [2.1, -0.55], [1.7, 0.2], [-0.5, 0.2]],
        0.16, "#5b9bf0", x, [[0.2, 0.38, 0.09], [0.8, 0.38, 0.09], [1.4, 0.38, 0.09]],
      ),
    );
    for (let i = 0; i < 9; i++) arm.add(box(0.18, 0.1, 0.12, "#fff", x, 0.62, -0.4 + i * 0.28));
  }
  const pickup = roller(0.42, 5, "#2459aa", "#cee5ff", 0, -0.25, 2.6);
  const lift = roller(0.26, 5, "#ffc548", "#fff3d0", 0, 0.45, 1.7);
  arm.add(pickup, lift);
  const motors = [-2.2, 2.2].map((x) => rod(0.3, 0.5, "#3a4a61", x, 0.6, -0.35));

  return {
    group: group(box(5.6, 0.3, 1.2, "#cee5ff", 0, 0.15, 0), arm, ...motors),
    move(t, knob) {
      arm.position.z = (knob - 1) * 1.7;
      pickup.rotation.x = -t * 7;
      lift.rotation.x = t * 10;
    },
    path(knob) {
      const back = knob - 1;
      return [
        point(0, -0.5, 4.6 + back * 1.7, 1.9),
        point(0, -0.45, 3.3 + back * 1.7, 1.9),
        point(0, 0.75, 2.1 + back * 1.2, 1.9),
        point(0, 1.15, 0.7, 1.9),
        point(0, 0.95, -0.5, 1.8),
      ];
    },
  };
};
