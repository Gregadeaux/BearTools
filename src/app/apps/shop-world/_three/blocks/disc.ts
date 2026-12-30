import { CylinderGeometry, DoubleSide, Mesh, MeshLambertMaterial } from "three";
import { box, group, put, rod } from "../kit";
import { point, type BuildModel, type PathPoint } from "./types";

/** Disc indexer: every ball gets its own pocket and rides round to the exit. */
export const disc: BuildModel = () => {
  const glass = new MeshLambertMaterial({ color: "#8fd3bb", transparent: true, opacity: 0.6, side: DoubleSide });
  const walls = [0, Math.PI].map((turn) =>
    put(new Mesh(new CylinderGeometry(1.98, 1.98, 0.85, 40, 1, true, Math.PI * 0.17, Math.PI * 0.66), glass), 0, 0.8, 0, 0, turn),
  );
  const wheel = group(
    rod(1.9, 0.16, "#14a07c", 0, 0.46, 0, "y", 40),
    rod(0.42, 0.8, "#ffc548", 0, 0.85, 0, "y"),
    rod(0.16, 1, "#3a4a61", 0, 0.95, 0, "y", 6),
  );
  for (let i = 0; i < 5; i++) {
    const tip = put(group(box(0.7, 0.55, 0.13, "#fff", 0.3, 0, 0)), 1.22, 0.82, 0, 0, 0.55);
    wheel.add(put(group(box(0.85, 0.55, 0.13, "#fff", 0.82, 0.82, 0), tip), 0, 0, 0, 0, i * Math.PI * 0.4));
  }
  const studs = [-2.45, 2.45].flatMap((x) => [-1.6, 1.6].map((z) => rod(0.2, 0.18, "#c7e9d9", x, 0.39, z, "y", 16)));

  return {
    group: group(box(5.6, 0.3, 4, "#c7e9d9", 0, 0.15, 0), ...walls, wheel, ...studs),
    move(t, knob) {
      wheel.rotation.y = t * (1 + knob * 3);
    },
    path() {
      const round: PathPoint[] = [];
      for (let a = 0.35; a < 2.9; a += 0.35) round.push(point(Math.sin(a) * 1.3, 0.98, Math.cos(a) * 1.3));
      return [point(0, 1.05, 2.1, 0.9), point(0.15, 1, 1.6, 0.1), ...round, point(0.1, 1, -1.6), point(0, 1, -2.1)];
    },
  };
};
