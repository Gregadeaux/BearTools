// Shows a driver where to go: the current goal bright, the next one faint.
import { Group, type Material, type Mesh, type MeshBasicMaterial } from "three";
import { BARRIER, FIELD, ZONE_DEPTH } from "../_lib/field";
import { BOX, HUB, type Goal } from "../_lib/goals";
import { distance, type Vec } from "../_lib/math";
import { block, chevron, COLORS, face, flat, painted, place, rectangle, round, strip } from "./kit";

const { length: L, width: W } = FIELD;
export type Showing = "now" | "next" | "off";

/** Everything that marks one goal. Its parts share a few see-through materials, so it can fade as a whole. */
class Mark {
  readonly group = new Group();
  private readonly faint: { material: MeshBasicMaterial; opacity: number }[] = [];

  private see(opacity: number): MeshBasicMaterial {
    const material = flat(COLORS.now, opacity);
    this.faint.push({ material, opacity });
    return material;
  }

  constructor(goal: Goal) {
    const line = this.see(0.95);
    const air = this.see(0.22);
    const wash = this.see(0.1);
    const { group } = this;
    switch (goal.type) {
      case "home": this.area(0, ZONE_DEPTH, ZONE_DEPTH, Math.PI, line, air, wash); break;
      case "out": this.area(BARRIER.far, L / 2, BARRIER.far, 0, line, air, wash); break;
      case "guard": this.area(L - ZONE_DEPTH, L, L - ZONE_DEPTH, 0, line, air, wash); break;
      case "gate": {
        const { left, right } = goal;
        const wide = distance(left, right);
        const middle = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
        // Drive to the right of the line from right to left.
        const way = Math.atan2(right.x - left.x, left.y - right.y);
        group.add(strip(left, right, 0.06, line, 4));
        group.add(face(place(block(0.01, wide, 0.45, air), middle.x, middle.y, 0.225), way));
        this.arrows(middle, way, [-0.55, 0, 0.55], 0.5, line);
        break;
      }
      case "spot":
      case "hold": {
        const rim = round(goal.radius, goal.radius, 0.3, air, 48);
        group.add(place(rim, goal.x, goal.y, 0.15));
        group.add(place(ringAround(goal.radius, 0.06, line), goal.x, goal.y));
        group.add(painted(circle(goal, goal.radius), wash, 3));
        break;
      }
      case "park": {
        const corner = (a: number, b: number): Vec => {
          const c = Math.cos(goal.heading) * BOX;
          const s = Math.sin(goal.heading) * BOX;
          return { x: goal.x + a * c - b * s, y: goal.y + a * s + b * c };
        };
        const corners = [corner(1, 1), corner(1, -1), corner(-1, -1), corner(-1, 1)];
        corners.forEach((from, i) => group.add(strip(from, corners[(i + 1) % 4], i === 0 ? 0.12 : 0.05, line, 4)));
        group.add(painted(corners, wash, 3));
        this.arrows(goal, goal.heading, [0.25], 0.6, line);
        break;
      }
      case "aim": {
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const plate = block(dx ? 0.01 : 1.2, dx ? 1.2 : 0.01, 0.3, air);
          group.add(place(plate, HUB.x + dx * 0.62, HUB.y + dy * 0.62, 1.1));
        }
        group.add(place(ringAround(1.5, 0.05, line), HUB.x, HUB.y));
        break;
      }
      case "evade": break;
    }
  }

  /** A zone with a low curtain on its edge and arrows that point in. */
  private area(x0: number, x1: number, edge: number, way: number, line: Material, air: Material, wash: Material) {
    this.group.add(painted(rectangle(x0, x1, 0, W), wash, 3));
    this.group.add(strip({ x: edge, y: 0 }, { x: edge, y: W }, 0.08, line, 4));
    this.group.add(place(block(0.01, W, 0.25, air), edge, W / 2, 0.125));
    for (const y of [1.6, W / 2, W - 1.6]) {
      const side = way === 0 ? 1 : -1;
      this.arrows({ x: edge + side * 1, y }, way, [0], 0.6, line);
    }
  }

  private arrows(at: Vec, way: number, steps: number[], size: number, material: Material) {
    for (const along of steps) {
      const arrow = painted(chevron(size), material, 5);
      arrow.rotation.z = way;
      this.group.add(place(arrow, at.x + Math.cos(way) * along, at.y + Math.sin(way) * along, 0.01));
    }
  }

  show(showing: Showing) {
    this.group.visible = showing !== "off";
    const share = showing === "now" ? 1 : 0.3;
    for (const { material, opacity } of this.faint) material.opacity = opacity * share;
  }

  color(color: string) {
    for (const { material } of this.faint) material.color.set(color);
  }
}

function circle(center: Vec, radius: number): Vec[] {
  return Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    return { x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
}

function ringAround(radius: number, width: number, material: Material): Mesh {
  const outer = Array.from({ length: 49 }, (_, i) => (i / 48) * 2 * Math.PI);
  const at = (angle: number, r: number): Vec => ({ x: Math.cos(angle) * r, y: Math.sin(angle) * r });
  return painted([...outer.map((a) => at(a, radius)), ...outer.toReversed().map((a) => at(a, radius - width))], material, 4);
}

export class GoalModel {
  readonly group = new Group();
  private readonly marks: Mark[];

  constructor(goals: Goal[]) {
    this.marks = goals.map((goal) => new Mark(goal));
    for (const mark of this.marks) this.group.add(mark.group);
  }

  /** `now` is the number of the current goal. Runs that go around show no next one, because it is the one you left. */
  update(now: number, showNext: boolean, onTarget: boolean) {
    this.marks.forEach((mark, i) => {
      mark.show(i === now ? "now" : showNext && i === now + 1 ? "next" : "off");
      mark.color(i === now && onTarget ? COLORS.good : COLORS.now);
    });
  }
}
