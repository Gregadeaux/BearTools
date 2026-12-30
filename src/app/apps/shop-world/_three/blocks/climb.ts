import { TorusGeometry } from "three";
import { box, group, OUTLINE, put, solid } from "../kit";
import type { BuildModel } from "./types";

/** Hook climber: two telescoping posts with hooks. It doesn't touch balls, so it has no path. */
export const climb: BuildModel = () => {
  const posts = [-3.2, 3.2].map((x) => {
    const hook = solid(
      new TorusGeometry(0.38, 0.11, 8, 16, Math.PI * 1.1), "#ffc548",
      new TorusGeometry(0.38, 0.11 + OUTLINE, 8, 16, Math.PI * 1.1), 0,
    );
    return put(group(box(0.26, 3.6, 0.26, "#d5dbe0"), put(hook, 0, 1.95, 0.38, 0, Math.PI / 2)), x, 2.3, 0);
  });
  const feet = [-3.2, 3.2].flatMap((x) => [
    box(0.5, 0.3, 1, "#ddd5ff", x, 0.15, 0),
    box(0.42, 3.6, 0.42, "#a488f5", x, 2.05, 0),
  ]);

  return {
    group: group(...feet, ...posts),
    move(_t, knob) {
      for (const post of posts) post.position.y = 2.35 + knob * 2.6;
    },
  };
};
