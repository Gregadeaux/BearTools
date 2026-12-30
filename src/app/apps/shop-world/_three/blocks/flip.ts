import { box, group, plate, rod, roller } from "../kit";
import { point, type BuildModel } from "./types";

/** Flip-down intake: an arm on a hinge that drops a row of wheels to the floor. */
export const flip: BuildModel = () => {
  const arm = group(rod(0.12, 5, "#d5dbe0", 0, 0.3, 1.35));
  arm.position.y = 1.05;
  const hinges = [-2.5, 2.5].map((x) => {
    arm.add(
      plate([[-0.2, 0.18], [1.4, 0.45], [2.9, -0.7], [2.6, -1], [1.3, 0.1], [-0.2, -0.18]], 0.16, "#ffc548", x, [[0, 0, 0.08]]),
    );
    return box(0.2, 1.1, 0.7, "#3a4a61", x, 0.75, 0);
  });
  const wheels = Array.from({ length: 6 }, (_, i) => roller(0.45, 0.42, "#e4572e", "#ffd4c4", -2 + i * 0.8, -0.7, 2.6));
  arm.add(...wheels);

  return {
    group: group(box(5.6, 0.3, 1.2, "#cee5ff", 0, 0.15, 0), arm, ...hinges),
    move(t, knob) {
      arm.rotation.x = (knob - 1) * 1.7;
      for (const wheel of wheels) wheel.rotation.x = -t * 7;
    },
    path(knob) {
      if (knob < 0.75) return "The intake is folded up. Drop it to the floor.";
      return [
        point(0, -0.5, 4.6, 1.9),
        point(0, -0.45, 3.2, 1.9),
        point(0, 0.7, 1.9, 1.9),
        point(0, 1.1, 0.6, 1.9),
        point(0, 0.95, -0.5, 1.8),
      ];
    },
  };
};
