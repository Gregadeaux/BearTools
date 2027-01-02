// What the 2026 field looks like. Everything uses the sizes in _lib/field.ts, so what you see is what you hit.
import { CapsuleGeometry, Group, Mesh, PlaneGeometry, SphereGeometry } from "three";
import { BUMPS, FIELD, SHELF, STATIONS, TOWER, WALL, ZONE_DEPTH } from "../_lib/field";
import {
  block, COLORS, face, filled, flat, joined, paint, painted, place, rectangle, solid, strip, type Alliance,
} from "./kit";
import { bump, hub, paints, tower, trench } from "./structures";

const { length: L, width: W } = FIELD;
/** Height of the guardrail. */
const RAIL = 0.5;
/** Between the stations, so nobody has one right in front of them. */
const POSTS = [...new Set(STATIONS.flatMap(({ y }) => [y - SHELF / 2, y + SHELF / 2]))];

export function makeField(): Group {
  const field = new Group();
  const metal = paint(COLORS.metal, { shine: 30 });
  const clear = paint(COLORS.plastic, { opacity: 0.1, shine: 90 });

  const floor = new Mesh(new PlaneGeometry(70, 60), paint(COLORS.floor));
  floor.rotation.x = -Math.PI / 2;
  field.add(place(floor, L / 2, W / 2, -0.02));
  field.add(painted(rectangle(-0.02, L + 0.02, -0.05, W + 0.05), paint(COLORS.carpet), 0));
  field.add(strip({ x: L / 2, y: 0 }, { x: L / 2, y: W }, 0.05, flat(COLORS.tape), 2));
  for (const y of [-0.03, W + 0.03]) {
    for (const z of [0.05, RAIL]) field.add(place(block(L, 0.05, 0.05, metal), L / 2, y, z));
    for (let x = 0; x <= L; x += L / 12) field.add(place(block(0.04, 0.04, RAIL, metal), x, y, RAIL / 2));
    field.add(place(block(L, 0.01, RAIL, clear), L / 2, y, RAIL / 2));
  }
  // The scoring table.
  field.add(place(block(5.6, 0.7, 0.76, paint(COLORS.black)), L / 2, -2.2, 0.38));

  field.add(half("blue"), place(face(half("red"), Math.PI), L, W));
  for (const { y } of STATIONS) field.add(driver(L + 0.65, W - y));
  return joined(field);
}

/** What belongs to one alliance, as it stands at the blue end. */
function half(alliance: Alliance): Group {
  const group = new Group();
  const tones = paints(alliance);
  const { color, metal, dark, black, art } = tones;
  const clear = paint(COLORS.plastic, { opacity: 0.1, shine: 90 });

  group.add(painted(rectangle(0, ZONE_DEPTH, 0, W), flat(COLORS[alliance], 0.16), 1));
  group.add(strip({ x: ZONE_DEPTH, y: 0 }, { x: ZONE_DEPTH, y: W }, 0.06, flat(COLORS[alliance]), 2));
  group.add(hub(tones), trench(true, tones), trench(false, tones), tower(tones));
  for (const one of BUMPS) if (one.x < L / 2) group.add(bump(one, tones));

  // The wall: metal below, clear above, and closed behind the tower.
  const { solid: low, top } = WALL;
  const closed = { from: TOWER.y - TOWER.wall / 2, to: TOWER.y + TOWER.wall / 2 };
  group.add(filled({ x0: -0.05, x1: 0, y0: 0, y1: W, z0: 0, z1: low }, metal));
  group.add(filled({ x0: -0.06, x1: 0.01, y0: 0, y1: W, z0: low - 0.05, z1: low }, color));
  group.add(filled({ x0: -0.05, x1: 0.002, y0: closed.from, y1: closed.to, z0: 0, z1: top }, black));
  group.add(filled({ x0: 0, x1: 0.006, y0: closed.from + 0.08, y1: closed.to - 0.08, z0: 1.05, z1: top - 0.1 }, art));
  for (const [y0, y1] of [[0, closed.from], [closed.to, W]]) {
    group.add(filled({ x0: -0.03, x1: -0.02, y0, y1, z0: low, z1: top }, clear));
  }
  group.add(filled({ x0: -0.05, x1: 0, y0: 0, y1: W, z0: top - 0.025, z1: top + 0.025 }, metal));
  for (const y of POSTS) group.add(filled({ x0: -0.045, x1: -0.005, y0: y - 0.02, y1: y + 0.02, z0: low, z1: top }, metal));

  const shelf = paint("#8b939c", { shine: 10 });
  const screen = paint("#24303d", { glow: "#101a26" });
  for (const { y } of STATIONS) {
    group.add(place(block(0.31, SHELF - 0.05, 0.03, shelf), -0.2, y, low + 0.01));
    // A laptop at the right end, where it hides the least.
    const right = y - SHELF / 2 + 0.24;
    const lid = place(block(0.015, 0.34, 0.2, screen), -0.1, right, low + 0.12);
    lid.rotation.z = -0.35;
    group.add(lid, place(block(0.22, 0.34, 0.02, dark), -0.22, right, low + 0.035));
  }
  return group;
}

/** Somebody at the other end, so you can tell how far away it is. */
function driver(x: number, y: number): Group {
  const group = new Group();
  group.add(place(solid(new CapsuleGeometry(0.2, 0.9, 6, 12), paint(COLORS.red)), x, y, 0.85));
  group.add(place(solid(new SphereGeometry(0.11, 16, 12), paint("#c99a78")), x, y, 1.62));
  return group;
}
