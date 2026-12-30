// Every toy shape is three draw calls: the shape, its outline and its edge lines. A shop full of them is thousands.
// Fusing puts all shapes that never move against each other into one mesh with vertex colors.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  DoubleSide,
  LineSegments,
  Matrix3,
  Matrix4,
  Mesh,
  MeshLambertMaterial,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { ink, isShared, share } from "./kit";

/** The one material of all fused shapes. */
export const painted = share(new MeshLambertMaterial({ vertexColors: true }));

type Kind = "paint" | "ink" | "line";
export type Shape = {
  kind: Kind;
  geometry: BufferGeometry;
  matrix: Matrix4;
  color: Color;
  bothSides: boolean;
  /** An outline among painted shapes: only its inside is seen, in one even color. */
  insideOut?: boolean;
};

/** Makes an outline into something that can be merged with painted shapes. */
export const insideOut = (shape: Shape): Shape =>
  shape.kind === "ink" ? { ...shape, kind: "paint", insideOut: true } : shape;

function shapeOf(object: Object3D): Omit<Shape, "matrix"> | null {
  if (!(object instanceof Mesh || object instanceof LineSegments) || object.children.length) return null;
  const geometry = object.geometry as BufferGeometry;
  const material = object.material as Material;
  if (material === ink.back) return { kind: "ink", geometry, color: ink.back.color, bothSides: false };
  if (material === ink.line) return { kind: "line", geometry, color: ink.line.color, bothSides: false };
  if (!(material instanceof MeshLambertMaterial) || !isShared(material) || material.map || material.vertexColors || material.transparent || material.emissive.getHex())
    return null;
  return { kind: "paint", geometry, color: material.color, bothSides: material.side === DoubleSide };
}

/** Takes the plain shapes under `root` out of the scene, placed as seen from `root`. Doesn't go into `stop`. */
export function collect(root: Object3D, stop: ReadonlySet<Object3D> = new Set()): Shape[] {
  const shapes: Shape[] = [];
  const taken: Object3D[] = [];
  const visit = (object: Object3D, parent: Matrix4) => {
    object.updateMatrix();
    const matrix = object === root ? new Matrix4() : parent.clone().multiply(object.matrix);
    const shape = object === root ? null : shapeOf(object);
    if (shape) {
      shapes.push({ ...shape, matrix });
      taken.push(object);
    }
    for (const child of object.children) if (!stop.has(child)) visit(child, matrix);
  };
  visit(root, new Matrix4());
  for (const object of taken) object.removeFromParent();
  return shapes;
}

/** One geometry out of many. With `bones`, each shape follows the bone with the same place in the list. */
export function merge(shapes: Shape[], bones?: number[]): BufferGeometry | null {
  if (!shapes.length) return null;
  const { kind } = shapes[0];
  let vertices = 0;
  let corners = 0;
  for (const { geometry, bothSides } of shapes) {
    const times = bothSides ? 2 : 1;
    vertices += geometry.attributes.position.count * times;
    corners += (geometry.index?.count ?? geometry.attributes.position.count) * times;
  }
  const position = new Float32Array(vertices * 3);
  const normal = kind === "paint" ? new Float32Array(vertices * 3) : null;
  const color = kind === "paint" ? new Uint8Array(vertices * 3) : null;
  const skinIndex = bones ? new Uint8Array(vertices * 4) : null;
  const skinWeight = bones ? new Float32Array(vertices * 4) : null;
  const index = vertices > 65535 ? new Uint32Array(corners) : new Uint16Array(corners);

  const point = new Vector3();
  const turn = new Matrix3();
  let at = 0;
  let corner = 0;
  shapes.forEach((shape, n) => {
    const from = shape.geometry.attributes;
    const order = shape.geometry.index;
    const count = from.position.count;
    turn.getNormalMatrix(shape.matrix);
    for (const side of shape.bothSides ? [1, -1] : [1]) {
      for (let i = 0; i < count; i++) {
        point.fromBufferAttribute(from.position, i).applyMatrix4(shape.matrix).toArray(position, (at + i) * 3);
        // Facing up, an outline gets the same light everywhere.
        if (normal && shape.insideOut) normal[(at + i) * 3 + 1] = 1;
        else if (normal)
          point
            .fromBufferAttribute(from.normal, i)
            .applyMatrix3(turn)
            .normalize()
            .multiplyScalar(side)
            .toArray(normal, (at + i) * 3);
        if (color) {
          color[(at + i) * 3] = Math.round(shape.color.r * 255);
          color[(at + i) * 3 + 1] = Math.round(shape.color.g * 255);
          color[(at + i) * 3 + 2] = Math.round(shape.color.b * 255);
        }
        if (bones && skinIndex && skinWeight) {
          skinIndex[(at + i) * 4] = bones[n];
          skinWeight[(at + i) * 4] = 1;
        }
      }
      const total = order?.count ?? count;
      for (let i = 0; i < total; i++) {
        // The back side is the same triangle the other way round.
        const read = side === 1 && !shape.insideOut ? i : i - (i % 3) + (2 - (i % 3));
        index[corner++] = at + (order ? order.getX(read) : read);
      }
      at += count;
    }
  });

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(position, 3));
  if (normal) geometry.setAttribute("normal", new BufferAttribute(normal, 3));
  if (color) geometry.setAttribute("color", new BufferAttribute(color, 3, true));
  if (skinIndex) geometry.setAttribute("skinIndex", new BufferAttribute(skinIndex, 4));
  if (skinWeight) geometry.setAttribute("skinWeight", new BufferAttribute(skinWeight, 4));
  geometry.setIndex(new BufferAttribute(index, 1));
  return geometry;
}

export const only = (shapes: Shape[], kind: Kind) => shapes.filter((shape) => shape.kind === kind);

function prune(object: Object3D, keep: ReadonlySet<Object3D>): boolean {
  for (const child of [...object.children]) if (prune(child, keep)) child.removeFromParent();
  return object.type === "Group" && !object.children.length && !keep.has(object);
}

/** Fuses everything under `root`, except across the `moving` objects: each of those keeps its own fused shape. */
export function fuse<T extends Object3D>(root: T, moving: Iterable<Object3D> = []): T {
  const stop = new Set(moving);
  for (const node of [root, ...stop]) {
    const shapes = collect(node, stop);
    const paint = merge(only(shapes, "paint"));
    const back = merge(only(shapes, "ink"));
    const line = merge(only(shapes, "line"));
    if (paint) {
      const mesh = new Mesh(paint, painted);
      mesh.castShadow = mesh.receiveShadow = true;
      node.add(mesh);
    }
    if (back) node.add(new Mesh(back, ink.back));
    if (line) node.add(new LineSegments(line, ink.line));
    new Set(shapes.map((shape) => shape.geometry)).forEach((geometry) => geometry.dispose());
  }
  prune(root, new Set([root, ...stop]));
  return root;
}

/** Finds which objects a model's own `move` moves, by trying it at a few moments. */
export function findMoving(root: Object3D, move: (time: number, knob: number) => void): Object3D[] {
  const all: Object3D[] = [];
  root.traverse((object) => {
    if (object !== root) all.push(object);
  });
  const poses = [[0, 0], [0.37, 0], [0.37, 0.5], [1.13, 1]].map(([time, knob]) => {
    move(time, knob);
    return all.map((object) => {
      object.updateMatrix();
      return object.matrix.clone();
    });
  });
  return all.filter((_, i) => poses.some((pose) => !pose[i].equals(poses[0][i])));
}
