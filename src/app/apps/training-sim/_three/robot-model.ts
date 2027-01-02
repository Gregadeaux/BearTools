// The robots and the cones. A robot is drawn by what it does in _lib/physics.ts: it tilts on bumps, and its modules turn.
import { ExtrudeGeometry, Group, Path, Shape, Vector2 } from "three";
import { CHASSIS, WHEEL } from "../_lib/drive-config";
import { CONE, type Cone } from "../_lib/cones";
import type { Robot } from "../_lib/physics";
import {
  block, chevron, COLORS, face, flat, joined, paint, painted, place, roller, round, sign, solid, type Alliance,
} from "./kit";

const HALF = CHASSIS.half;
/** Around the bumper zone, 2.5 to 5.75 inches up. */
const BUMPER = { bottom: 0.055, top: 0.18, thick: 0.083 };

/** The bumpers: a square with round corners and a hole for the frame. */
function ring(): ExtrudeGeometry {
  const outline = (half: number, corner: number) => {
    const points: Vector2[] = [];
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j <= 6; j++) {
        const angle = ((i + j / 6) * Math.PI) / 2;
        const turn = ((i + 0.5) * Math.PI) / 2;
        points.push(new Vector2(
          Math.sign(Math.cos(turn)) * (half - corner) + Math.cos(angle) * corner,
          Math.sign(Math.sin(turn)) * (half - corner) + Math.sin(angle) * corner,
        ));
      }
    }
    return points;
  };
  const shape = new Shape(outline(HALF, 0.07));
  shape.holes.push(new Path(outline(HALF - BUMPER.thick, 0.02)));
  return new ExtrudeGeometry(shape, { depth: BUMPER.top - BUMPER.bottom, bevelEnabled: false }).rotateX(-Math.PI / 2);
}

export class RobotModel {
  readonly group = new Group();
  private readonly modules: Group[] = [];

  constructor(alliance: Alliance, label: string) {
    const { group } = this;
    // Turned around the vertical first, then tilted.
    group.rotation.order = "YZX";
    const body = paint(alliance === "blue" ? COLORS.navy : "#3a3d42", { shine: 25 });
    const metal = paint(COLORS.metal, { shine: 40 });
    const black = paint(COLORS.black, { shine: 15 });
    const gold = paint(COLORS.gold, { glow: "#4a3300" });
    const white = flat(COLORS.tape);

    const still = new Group();
    still.add(place(solid(ring(), paint(COLORS[alliance])), 0, 0, BUMPER.bottom));
    for (let side = 0; side < 4; side++) {
      const turn = (side * Math.PI) / 2;
      const text = sign(0.5, 0.11, (pen, w, h) => {
        pen.fillStyle = "#ffffff";
        pen.font = `bold ${h * 0.95}px sans-serif`;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.fillText(label, w / 2, h * 0.54, w);
      });
      still.add(face(place(text, Math.cos(turn) * (HALF + 0.003), Math.sin(turn) * (HALF + 0.003), 0.118), turn));
    }

    const frame = 2 * (HALF - BUMPER.thick);
    still.add(place(block(frame, frame, 0.03, metal), 0, 0, 0.14));
    for (const side of [1, -1]) {
      still.add(place(block(frame, 0.03, 0.06, metal), 0, side * (frame / 2 - 0.015), 0.2));
      // Side plates with an arrow that points to the front.
      still.add(place(block(0.46, 0.016, 0.32, body), -0.06, side * 0.17, 0.36));
      for (const x of [-0.16, -0.04, 0.08]) {
        const arrow = painted(chevron(0.13), gold, 0);
        arrow.rotation.x = side > 0 ? Math.PI : 0;
        still.add(place(arrow, x, side * 0.18, 0.38));
      }
      still.add(place(block(0.3, 0.02, 0.035, metal), 0.2, side * 0.25, 0.3));
    }
    // The intake is the front, the shooter hood the back.
    still.add(place(roller(0.045, 0.56, gold), 0.33, 0, 0.3));
    still.add(place(roller(0.028, 0.56, gold), 0.25, 0, 0.38));
    still.add(place(block(0.02, 0.34, 0.24, body), -0.29, 0, 0.4));
    still.add(place(block(0.22, 0.34, 0.016, body), -0.18, 0, CHASSIS.height - 0.03));
    still.add(place(block(0.17, 0.09, 0.16, black), -0.14, 0, 0.24));
    const light = round(0.022, 0.016, 0.05, paint("#ff9a2e", { glow: "#c25a00" }), 12);
    still.add(place(light, -0.27, 0.12, CHASSIS.height));

    const d = CHASSIS.wheelOffset;
    for (const [x, y] of [[d, d], [d, -d], [-d, d], [-d, -d]]) {
      still.add(place(block(0.12, 0.12, 0.08, black), x, y, 0.2));
      const turning = new Group();
      turning.add(place(round(0.062, 0.062, 0.02, metal), 0, 0, 0.25));
      turning.add(place(block(0.11, 0.02, 0.008, white), 0, 0, 0.264));
      turning.add(place(roller(WHEEL.radius, 0.038, black), 0, 0, WHEEL.radius));
      this.modules.push(turning);
      group.add(place(turning, x, y));
    }
    group.add(joined(still));
  }

  update(robot: Robot) {
    place(this.group, robot.x, robot.y, robot.z);
    this.group.rotation.set(robot.roll, robot.heading, robot.pitch);
    robot.modules.forEach((module, i) => face(this.modules[i], module.angle));
  }
}

export class ConeModel {
  readonly group = new Group();
  private readonly tilt = new Group();

  constructor() {
    const orange = paint(COLORS.cone, { glow: "#4a1c00" });
    this.tilt.add(place(block(CONE.base * 2, CONE.base * 2, 0.025, orange), 0, 0, 0.0125));
    this.tilt.add(place(round(CONE.radius, 0.022, CONE.height - 0.025, orange), 0, 0, CONE.height / 2 + 0.0125));
    this.tilt.add(place(round(0.074, 0.05, 0.1, paint(COLORS.tape)), 0, 0, 0.27));
    this.group.add(this.tilt);
  }

  update(cone: Cone) {
    place(this.group, cone.x, cone.y);
    this.group.rotation.y = cone.way;
    // It rolls over the edge of its base until it lies on its side.
    const angle = cone.tipped * 1.38;
    this.tilt.rotation.z = -angle;
    this.tilt.position.set(0, Math.sin(angle) * CONE.base, 0);
  }
}
