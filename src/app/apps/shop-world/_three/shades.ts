// Simple shadows for the bears of a crowd: one flat shape on the floor for each, all drawn in one go.
// They have the shape, direction and color that the real shadow of a plain bear has.
import { InstancedMesh, LessDepth, Matrix4, MeshBasicMaterial, Quaternion, Shape, ShapeGeometry, Vector2, Vector3 } from "three";

/** Where the sun stands, seen from what it shines on. */
export const SUN = new Vector3(9, 20, 14);

const MOST = 256;
/** The balls that make the shadow: how high they are and how big. */
const BALLS = [[0.25, 0.4], [1.02, 0.74], [1.85, 0.66]];
/** What is left of the light where the sun doesn't reach. */
const DARK = 0.38;

/** The outer edge around the shadows of the balls, with the shadow pointing up. */
function outline(): Vector2[] {
  const slope = Math.hypot(SUN.x, SUN.z) / SUN.y;
  const points = BALLS.flatMap(([height, radius]) =>
    Array.from({ length: 24 }, (_, i) => {
      const angle = (i * Math.PI) / 12;
      return new Vector2(Math.cos(angle) * radius, height * slope + Math.sin(angle) * radius * Math.hypot(1, slope));
    }),
  );
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = (list: Vector2[]) => {
    const edge: Vector2[] = [];
    for (const point of list) {
      while (edge.length > 1) {
        const [a, b] = edge.slice(-2);
        if ((b.x - a.x) * (point.y - a.y) - (b.y - a.y) * (point.x - a.x) > 0) break;
        edge.pop();
      }
      edge.push(point);
    }
    return edge.slice(0, -1);
  };
  return [...half(points), ...half([...points].reverse())];
}

export class Shades {
  readonly mesh: InstancedMesh;
  private matrix = new Matrix4();
  private at = new Vector3();
  private size = new Vector3();
  private turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(SUN.x, SUN.z));

  constructor() {
    const geometry = new ShapeGeometry(new Shape(outline()));
    geometry.rotateX(-Math.PI / 2);
    // Where two shadows meet only the upper one is drawn, so it doesn't get darker there.
    const material = new MeshBasicMaterial({ color: "#000", transparent: true, opacity: DARK, depthFunc: LessDepth });
    this.mesh = new InstancedMesh(geometry, material, MOST);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.mesh.count = 0;
  }

  clear() {
    this.mesh.count = 0;
  }

  add(x: number, z: number, size: number) {
    const { mesh } = this;
    if (mesh.count >= MOST) return;
    this.at.set(x, 0.2 - (mesh.count % 50) * 0.0014, z);
    this.size.set(size, 1, size);
    mesh.setMatrixAt(mesh.count++, this.matrix.compose(this.at, this.turn, this.size));
    mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    (this.mesh.material as MeshBasicMaterial).dispose();
    this.mesh.dispose();
  }
}
