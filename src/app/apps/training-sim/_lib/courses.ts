// Builds cone courses: where the cones stand, and the gates that say which way to drive past them.
import type { Goal } from "./goals";
import { DEGREE, distance, type Vec } from "./math";

export type Gate = Extract<Goal, { type: "gate" }>;
export type Course = { cones: Vec[]; goals: Goal[] };

const scale = (v: Vec, k: number): Vec => ({ x: v.x * k, y: v.y * k });
const plus = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y });
const toward = (degrees: number): Vec => ({ x: Math.cos(degrees * DEGREE), y: Math.sin(degrees * DEGREE) });

/** Past one cone. `side` is where you drive, seen from the cone, and `travel` is the way you go. */
export function pass(cone: Vec, side: Vec, travel: Vec, reach = 1.5): Gate {
  const far = plus(cone, scale(side, reach));
  const onLeft = travel.x * side.y - travel.y * side.x > 0;
  return { type: "gate", left: onLeft ? far : cone, right: onLeft ? cone : far };
}

/** In and out through a row of cones, around the last one, and back. */
export function slalom(cones: Vec[], reach?: number): Course {
  const first = cones[0];
  const last = cones[cones.length - 1];
  const out = scale({ x: last.x - first.x, y: last.y - first.y }, 1 / distance(first, last));
  const left = { x: -out.y, y: out.x };
  const sides = cones.map((_, i) => scale(left, i % 2 ? -1 : 1));
  const there = cones.map((cone, i) => pass(cone, sides[i], out, reach));
  const back = cones.map((cone, i) => pass(cone, scale(sides[i], -1), scale(out, -1), reach)).reverse();
  return { cones, goals: [...there, ...back] };
}

/** Around a cone, past lines that reach out from it like spokes. `way` is 1 for counterclockwise. */
export const around = (cone: Vec, spokes: number[], way: 1 | -1, reach?: number): Gate[] =>
  spokes.map((degrees) => pass(cone, toward(degrees), scale(toward(degrees + 90), way), reach));

/** Two cones with just enough room between them for a robot that is square to the gate. */
export function needle(x: number, y: number, travel: number, width = 1.35): Course {
  const left = plus({ x, y }, scale(toward(travel + 90), width / 2));
  const right = plus({ x, y }, scale(toward(travel - 90), width / 2));
  return { cones: [left, right], goals: [{ type: "gate", left, right }] };
}

/** A parking box with a cone at each corner. Drive in from behind: `degrees` is where the front ends up. */
export function garage(x: number, y: number, degrees: number): Course {
  const corner = 0.74;
  const ahead = scale(toward(degrees), corner);
  const left = scale(toward(degrees + 90), corner);
  return {
    cones: [1, -1].flatMap((a) => [1, -1].map((b) => plus({ x, y }, plus(scale(ahead, a), scale(left, b))))),
    goals: [{ type: "park", x, y, heading: degrees * DEGREE }],
  };
}

export const join = (...courses: Course[]): Course => ({
  cones: courses.flatMap((course) => course.cones),
  goals: courses.flatMap((course) => course.goals),
});
