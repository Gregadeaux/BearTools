import { Earcut } from "three/src/extras/Earcut.js";
import { corners, reach, type Placed, type Point, type Profile, type Solid } from "./solid";

/** Corners around each through hole. */
const TUBE_SIDES = 48;

/** Nine numbers per triangle: three corners, counter-clockwise from outside. */
function triangles({ rings, engraving, through }: Solid): number[] {
  const radius = Math.max(...rings.map((ring) => reach(ring.profile)));
  // Keeps round faces within about 0.015 mm of a true circle.
  const sides = radius <= 10 ? 72 : radius <= 42 ? 144 : 288;
  const loops = new Map<Profile, Point[]>();
  const loop = (profile: Profile) => {
    const points = loops.get(profile) ?? corners(profile, sides);
    loops.set(profile, points);
    return points;
  };

  const out: number[] = [];
  /** The faces between two loops with equally many corners. */
  const wall = (a: Point[], za: number, b: Point[], zb: number) =>
    a.forEach((a1, i) => {
      const next = (i + 1) % a.length;
      const a2 = a[next], b1 = b[i], b2 = b[next];
      out.push(a1.x, a1.y, za, a2.x, a2.y, za, b2.x, b2.y, zb);
      out.push(a1.x, a1.y, za, b2.x, b2.y, zb, b1.x, b1.y, zb);
    });
  const flat = (outer: Point[], holes: Point[][], z: number, up: boolean) => {
    const all = [outer, ...holes].flat();
    let start = outer.length;
    const starts = holes.map((hole) => (start += hole.length) - hole.length);
    const found = Earcut.triangulate(all.flatMap(({ x, y }) => [x, y]), starts);
    for (let i = 0; i < found.length; i += 3) {
      const [a, b, c] = [all[found[i]], all[found[i + 1]], all[found[i + 2]]];
      const ccw = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) > 0;
      for (const p of ccw === up ? [a, b, c] : [a, c, b]) out.push(p.x, p.y, z);
    }
  };

  // Each hole's corners are turned by a different amount. Evenly spaced holes would
  // otherwise have corners exactly in line, which leaves cracks when filling the face.
  const tubes = (through?.centres ?? []).map(({ x, y }, hole) =>
    Array.from({ length: TUBE_SIDES }, (_, i) => {
      const angle = (i * 2 * Math.PI) / TUBE_SIDES + (hole + 1) * 0.37;
      const radius = through?.radius ?? 0;
      return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle) };
    }),
  );
  for (const tube of tubes) wall(tube, rings[through?.ring ?? 0].z, tube, rings[0].z);

  rings.forEach((ring, i) => {
    const next = rings[(i + 1) % rings.length];
    const a = loop(ring.profile), b = loop(next.profile);
    if (ring.z !== next.z) {
      wall(a, ring.z, b, next.z);
      return;
    }
    // Going inward the face looks up, going outward it looks down.
    const up = reach(ring.profile) > reach(next.profile);
    const shapes = engraving?.ring === i ? engraving.shapes : [];
    const floor = ring.z - (engraving?.depth ?? 0);
    const open = i === 0 || i === through?.ring ? tubes : [];
    flat(up ? a : b, [up ? b : a, ...shapes.map((shape) => shape.outline), ...open], ring.z, up);
    for (const { outline, islands } of shapes) {
      wall(outline, ring.z, outline, floor);
      flat(outline, islands, floor, true);
      for (const island of islands) {
        wall(island, floor, island, ring.z);
        flat(island, [], ring.z, true);
      }
    }
  });
  return out;
}

/** A binary STL, in millimetres, holding every part. */
export function buildStl(parts: Placed[]): ArrayBuffer {
  const meshes = new Map<Solid, number[]>();
  for (const { solid } of parts) {
    if (!meshes.has(solid)) meshes.set(solid, triangles(solid));
  }
  const mesh = (solid: Solid) => meshes.get(solid) ?? [];
  const count = parts.reduce((sum, p) => sum + mesh(p.solid).length / 9, 0);

  const buffer = new ArrayBuffer(84 + count * 50);
  const view = new DataView(buffer);
  // The header must not start with "solid", which marks a text STL.
  [..."BearTools, units: mm"].forEach((letter, i) => view.setUint8(i, letter.charCodeAt(0)));
  view.setUint32(80, count, true);
  let at = 84;
  for (const { solid, x, y } of parts) {
    const m = mesh(solid);
    for (let t = 0; t < m.length; t += 9) {
      const ux = m[t + 3] - m[t], uy = m[t + 4] - m[t + 1], uz = m[t + 5] - m[t + 2];
      const vx = m[t + 6] - m[t], vy = m[t + 7] - m[t + 1], vz = m[t + 8] - m[t + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const size = Math.hypot(nx, ny, nz) || 1;
      view.setFloat32(at, nx / size, true);
      view.setFloat32(at + 4, ny / size, true);
      view.setFloat32(at + 8, nz / size, true);
      for (let i = 0; i < 9; i++) {
        const shift = i % 3 === 0 ? x : i % 3 === 1 ? y : 0;
        view.setFloat32(at + 12 + i * 4, m[t + i] + shift, true);
      }
      at += 50;
    }
  }
  return buffer;
}
