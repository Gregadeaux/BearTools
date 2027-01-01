import {
  boreOutline,
  circumradius,
  cornerAngles,
  outerOutline,
  pointAt,
  type Spacer,
} from "./spacer";

/** A spacer and where its centre goes. Every part stands on z = 0. */
export type Placed = { spacer: Spacer; x: number; y: number };

/** Nine numbers per triangle: three corners, counter-clockwise from outside. */
function triangles(spacer: Spacer): number[] {
  const outer = outerOutline(spacer);
  const bore = boreOutline(spacer);

  // Both outlines are cut at the same directions, so each slice of the ring is a
  // plain four-sided wedge and the mesh has no gaps, whatever the two shapes are.
  const cuts = [...cornerAngles(outer), ...cornerAngles(bore)];
  if (!outer.points || !bore.points) {
    const radius = circumradius(outer);
    // Keeps round faces within about 0.015 mm of a true circle.
    const sides = radius <= 10 ? 72 : radius <= 42 ? 144 : 288;
    for (let i = 0; i < sides; i++) cuts.push((i * 360) / sides);
  }
  const angles = cuts
    .sort((a, b) => a - b)
    .filter((angle, i, all) => i === 0 || angle - all[i - 1] > 1e-6);

  const ring = angles.map((angle) => ({
    o: pointAt(outer, angle),
    i: pointAt(bore, angle),
  }));
  const top = spacer.length;
  const out: number[] = [];
  const quad = (...corners: [number, number, number][]) => {
    const [a, b, c, d] = corners;
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  };
  ring.forEach((here, index) => {
    const next = ring[(index + 1) % ring.length];
    const { o: o1, i: i1 } = here;
    const { o: o2, i: i2 } = next;
    quad([o1.x, o1.y, 0], [o2.x, o2.y, 0], [o2.x, o2.y, top], [o1.x, o1.y, top]);
    quad([i2.x, i2.y, 0], [i1.x, i1.y, 0], [i1.x, i1.y, top], [i2.x, i2.y, top]);
    quad([i1.x, i1.y, top], [o1.x, o1.y, top], [o2.x, o2.y, top], [i2.x, i2.y, top]);
    quad([i1.x, i1.y, 0], [i2.x, i2.y, 0], [o2.x, o2.y, 0], [o1.x, o1.y, 0]);
  });
  return out;
}

/** A binary STL, in millimetres, holding every part. */
export function buildStl(parts: Placed[]): ArrayBuffer {
  const meshes = new Map<Spacer, number[]>();
  for (const { spacer } of parts) {
    if (!meshes.has(spacer)) meshes.set(spacer, triangles(spacer));
  }
  const mesh = (spacer: Spacer) => meshes.get(spacer) ?? [];
  const count = parts.reduce((sum, p) => sum + mesh(p.spacer).length / 9, 0);

  const buffer = new ArrayBuffer(84 + count * 50);
  const view = new DataView(buffer);
  // The header must not start with "solid", which marks a text STL.
  [..."BearTools Spacer Maker, units: mm"].forEach((letter, i) =>
    view.setUint8(i, letter.charCodeAt(0)),
  );
  view.setUint32(80, count, true);
  let at = 84;
  for (const { spacer, x, y } of parts) {
    const m = mesh(spacer);
    for (let t = 0; t < m.length; t += 9) {
      const ux = m[t + 3] - m[t], uy = m[t + 4] - m[t + 1], uz = m[t + 5] - m[t + 2];
      const vx = m[t + 6] - m[t], vy = m[t + 7] - m[t + 1], vz = m[t + 8] - m[t + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const size = Math.hypot(nx, ny, nz) || 1;
      [nx / size, ny / size, nz / size].forEach((value, i) =>
        view.setFloat32(at + i * 4, value, true),
      );
      for (let i = 0; i < 9; i++) {
        const shift = i % 3 === 0 ? x : i % 3 === 1 ? y : 0;
        view.setFloat32(at + 12 + i * 4, m[t + i] + shift, true);
      }
      at += 50;
    }
  }
  return buffer;
}
