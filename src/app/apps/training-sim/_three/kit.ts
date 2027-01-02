// Small helpers every 3D part of this app shares. Field coordinates (x along the field, y to the left, z up) become
// three.js coordinates (x, z, -y). That only happens in here.
import {
  BoxGeometry, BufferGeometry, CanvasTexture, ColorManagement, CylinderGeometry, DoubleSide, Float32BufferAttribute, Group,
  Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshPhongMaterial, PlaneGeometry, Shape, ShapeGeometry, Vector2, Vector3,
  type Material, type Object3D,
} from "three";
import type { Box } from "../_lib/field";
import type { Vec } from "../_lib/math";

// Shop World, the other 3D app, switches this off for the whole site. Doing the same here keeps the colors equal
// whichever app was open first. It has to happen before the first color is made.
ColorManagement.enabled = false;

export const COLORS = {
  carpet: "#7f868e", floor: "#434a53", sky: "#39424d", metal: "#c3cad1", dark: "#5f6974", plastic: "#dfeaf2",
  black: "#1d2024", blue: "#2a62c9", red: "#cf3540", tape: "#f4f5f6", cone: "#ff7a1a", gold: "#ffc548", navy: "#1b3352",
  now: "#ffe14a", good: "#5df08a",
};
export type Alliance = "blue" | "red";

export function place<T extends Object3D>(object: T, x: number, y: number, z = 0): T {
  object.position.set(x, z, -y);
  return object;
}

/** Turns something that was built pointing along x. */
export function face<T extends Object3D>(object: T, heading: number): T {
  object.rotation.y = heading;
  return object;
}

export function paint(color: string, { opacity = 1, shine = 0, glow = "#000000" } = {}): Material {
  const look = { color, emissive: glow, ...(opacity < 1 && { transparent: true, opacity, depthWrite: false }) };
  return shine > 0 ? new MeshPhongMaterial({ ...look, shininess: shine, specular: "#5a6068" }) : new MeshLambertMaterial(look);
}

/** The same brightness from every side, for markings. */
export const flat = (color: string, opacity = 1) =>
  new MeshBasicMaterial({ color, side: DoubleSide, opacity, transparent: opacity < 1, depthWrite: opacity >= 1 });

/** A mesh that throws and catches shadows, unless it is see-through. */
export function solid(geometry: BufferGeometry, material: Material): Mesh {
  const mesh = new Mesh(geometry, material);
  mesh.castShadow = mesh.receiveShadow = !material.transparent;
  return mesh;
}

/** A box by its size along x, y and z, centered on its position. */
export const block = (x: number, y: number, z: number, material: Material) => solid(new BoxGeometry(x, z, y), material);

/** A box by its edges on the field. */
export const filled = ({ x0, x1, y0, y1, z0, z1 }: Box, material: Material) =>
  place(block(x1 - x0, y1 - y0, z1 - z0, material), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);

/** An upright cylinder, or a cone when the top is smaller. */
export const round = (bottom: number, top: number, height: number, material: Material, sides = 24) =>
  solid(new CylinderGeometry(top, bottom, height, sides), material);

/** The same, lying down along y. */
export function roller(radius: number, width: number, material: Material): Mesh {
  const mesh = round(radius, radius, width, material);
  mesh.rotation.x = Math.PI / 2;
  return mesh;
}

/** A round bar between two points, each as x, y and z. */
export function rod(from: [number, number, number], to: [number, number, number], radius: number, material: Material): Mesh {
  const [start, end] = [from, to].map(([x, y, z]) => new Vector3(x, z, -y));
  const mesh = round(radius, radius, start.distanceTo(end), material, 8);
  mesh.position.copy(start).lerp(end, 0.5);
  mesh.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), end.sub(start).normalize());
  return mesh;
}

/** Hard edges between the sides of a round shape with only a few of them. */
export function faceted(geometry: BufferGeometry): BufferGeometry {
  const sharp = geometry.toNonIndexed();
  sharp.computeVertexNormals();
  return sharp;
}

/** A flat shape on the floor. Higher layers are drawn over lower ones. */
export function painted(points: Vec[], material: Material, layer = 1): Mesh {
  const mesh = new Mesh(new ShapeGeometry(new Shape(points.map(({ x, y }) => new Vector2(x, y)))), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.002 * layer;
  mesh.receiveShadow = !material.transparent;
  return mesh;
}

export const rectangle = (x0: number, x1: number, y0: number, y1: number): Vec[] => [
  { x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 },
];

/** A strip of tape between two points on the floor. */
export function strip(from: Vec, to: Vec, width: number, material: Material, layer = 1): Mesh {
  const long = Math.hypot(to.x - from.x, to.y - from.y);
  const side = { x: (-(to.y - from.y) / long) * (width / 2), y: ((to.x - from.x) / long) * (width / 2) };
  return painted(
    [
      { x: from.x + side.x, y: from.y + side.y }, { x: from.x - side.x, y: from.y - side.y },
      { x: to.x - side.x, y: to.y - side.y }, { x: to.x + side.x, y: to.y + side.y },
    ],
    material, layer,
  );
}

/** An arrowhead around (0, 0) that points along x. */
export const chevron = (size: number): Vec[] => [
  { x: size * 0.5, y: 0 }, { x: -size * 0.1, y: size * 0.6 }, { x: -size * 0.5, y: size * 0.6 }, { x: size * 0.1, y: 0 },
  { x: -size * 0.5, y: -size * 0.6 }, { x: -size * 0.1, y: -size * 0.6 },
];

/** A picture drawn with the canvas, as an upright sign that faces along x. */
export function sign(width: number, height: number, draw: (pen: CanvasRenderingContext2D, w: number, h: number) => void): Mesh {
  const canvas = document.createElement("canvas");
  canvas.height = 128;
  canvas.width = Math.round((128 * width) / height);
  const pen = canvas.getContext("2d");
  if (pen) draw(pen, canvas.width, canvas.height);
  const map = new CanvasTexture(canvas);
  map.anisotropy = 4;
  const mesh = new Mesh(new PlaneGeometry(width, height).rotateY(Math.PI / 2), new MeshLambertMaterial({ map, transparent: true }));
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * The same picture with one mesh for each material, which is far less work for a slow computer. For things that don't move
 * against each other. Pictures stay meshes of their own.
 */
export function joined(root: Object3D): Group {
  root.updateMatrixWorld(true);
  const alike = new Map<Mesh["material"], Mesh[]>();
  root.traverse((object) => {
    if (object instanceof Mesh) alike.set(object.material, [...(alike.get(object.material) ?? []), object]);
  });
  const result = new Group();
  for (const [material, parts] of alike) {
    const points = parts.map(({ geometry, matrixWorld }) =>
      (geometry.index ? geometry.toNonIndexed() : geometry.clone()).applyMatrix4(matrixWorld));
    const geometry = new BufferGeometry();
    for (const name of ["position", "normal", "uv"]) {
      const { itemSize } = points[0].getAttribute(name);
      const values = points.flatMap((one) => Array.from(one.getAttribute(name).array));
      geometry.setAttribute(name, new Float32BufferAttribute(values, itemSize));
    }
    const mesh = new Mesh(geometry, material);
    mesh.castShadow = parts[0].castShadow;
    mesh.receiveShadow = parts[0].receiveShadow;
    result.add(mesh);
    for (const one of [...points, ...parts.map((part) => part.geometry)]) one.dispose();
  }
  return result;
}

/** Gives everything under an object back to the graphics card. */
export function dispose(root: Object3D) {
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    for (const material of [object.material].flat()) {
      if ("map" in material && material.map instanceof CanvasTexture) material.map.dispose();
      material.dispose();
    }
  });
}
