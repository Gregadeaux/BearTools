// The building blocks every 3D scene in this app shares: toy materials, ink outlines, simple shapes, lights.
// One look everywhere: flat colors, a dark outline around each shape and thin lines on its edges.
import {
  BackSide,
  BoxGeometry,
  ColorManagement,
  CylinderGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  LinearSRGBColorSpace,
  LineBasicMaterial,
  LineSegments,
  Material,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Path,
  PCFShadowMap,
  Shape,
  SphereGeometry,
  Vector2,
  WebGLRenderer,
  type BufferGeometry,
  type Object3D,
  type Scene,
  type Texture,
  type WebGLRendererParameters,
} from "three";

// The colors were picked by eye without color management, so light is added up on the screen values as they are.
// This has to happen before the first Color is made, which is why it is at the top of the file everyone imports.
ColorManagement.enabled = false;

export const INK = "#20221f";

/** The color of a shape: a value like "#5b9bf0", or a material of your own (you dispose of that one). */
export type Paint = string | Material;
export type Axis = "x" | "y" | "z";

// Things that outlive a renderer need care. three.js makes every renderer listen for the "dispose" of each material,
// texture and geometry it draws, and that listener holds on to the renderer with its whole WebGL context.
// For things that are never disposed of we note which renderer added which listener, and take it off again when
// that renderer goes. Other renderers don't notice.
type Lasting = Material | Texture | BufferGeometry;
type Listeners = {
  addEventListener(type: string, listener: (event: object) => void): void;
  removeEventListener(type: string, listener: (event: object) => void): void;
};
const lasting = new Map<Lasting, { renderer: WebGLRenderer; stop(): void }[]>();
let drawing: WebGLRenderer | null = null;

/** Marks something as used by more than one renderer, or for longer than one. */
export function keep<T extends Lasting>(thing: T): T {
  if (lasting.has(thing)) return thing;
  const heard: { renderer: WebGLRenderer; stop(): void }[] = [];
  lasting.set(thing, heard);
  const events = thing as unknown as Listeners;
  const add = events.addEventListener.bind(thing);
  events.addEventListener = (type, listener) => {
    add(type, listener);
    if (drawing) heard.push({ renderer: drawing, stop: () => events.removeEventListener(type, listener) });
  };
  return thing;
}

/** Disposes of something that was kept. */
export function letGo(thing: Lasting) {
  lasting.delete(thing);
  thing.dispose();
}

function forget(renderer: WebGLRenderer) {
  for (const heard of lasting.values()) {
    const others = heard.filter((one) => one.renderer !== renderer);
    for (const one of heard) if (one.renderer === renderer) one.stop();
    heard.splice(0, heard.length, ...others);
  }
}

const shared = new Set<Material>();
/** Marks a material as used by many scenes, so disposeTree leaves it alone. */
export function share<M extends Material>(material: M): M {
  shared.add(material);
  if (material instanceof MeshLambertMaterial && material.map) keep(material.map);
  return keep(material);
}

export const isShared = (material: Material) => shared.has(material);

const inkBack = share(new MeshBasicMaterial({ color: INK, side: BackSide }));
const inkLine = share(new LineBasicMaterial({ color: INK }));
const toys = new Map<string, MeshLambertMaterial>();
const toysBothSides = new Map<string, MeshLambertMaterial>();

/** The toy material of a color. The same color gives the same material, so never change or dispose of it. */
export function mat(color: string): MeshLambertMaterial {
  let material = toys.get(color);
  if (!material) toys.set(color, (material = share(new MeshLambertMaterial({ color }))));
  return material;
}

/** The same, for shapes you can look inside of. */
export function matBothSides(color: string): MeshLambertMaterial {
  let material = toysBothSides.get(color);
  if (!material)
    toysBothSides.set(color, (material = share(new MeshLambertMaterial({ color, side: DoubleSide }))));
  return material;
}

/** The dark materials of the outlines and the edge lines. */
export const ink = { back: inkBack, line: inkLine };

/**
 * A shape with ink. `hull` is the same shape a little bigger: its inside is drawn dark, which gives the outline.
 * Edges sharper than `edge` degrees get a thin line; 0 draws none.
 */
export function solid(geometry: BufferGeometry, paint: Paint, hull: BufferGeometry | null, edge = 25): Group {
  const group = new Group();
  const mesh = new Mesh(geometry, typeof paint === "string" ? mat(paint) : paint);
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  if (hull) group.add(new Mesh(hull, inkBack));
  if (edge) group.add(new LineSegments(new EdgesGeometry(geometry, edge), inkLine));
  return group;
}

/** How thick the outline of a box or rod is. */
export const OUTLINE = 0.045;

export function box(w: number, h: number, d: number, paint: Paint, x = 0, y = 0, z = 0): Group {
  const group = solid(
    new BoxGeometry(w, h, d),
    paint,
    new BoxGeometry(w + OUTLINE * 2, h + OUTLINE * 2, d + OUTLINE * 2),
  );
  group.position.set(x, y, z);
  return group;
}

export function rod(radius: number, length: number, paint: Paint, x = 0, y = 0, z = 0, axis: Axis = "x", segments = 24): Group {
  const group = new Group();
  const inner = solid(
    new CylinderGeometry(radius, radius, length, segments),
    paint,
    new CylinderGeometry(radius + OUTLINE, radius + OUTLINE, length + OUTLINE * 2, segments),
  );
  if (axis === "x") inner.rotation.z = Math.PI / 2;
  if (axis === "z") inner.rotation.x = Math.PI / 2;
  group.add(inner);
  group.position.set(x, y, z);
  return group;
}

/** A flat side plate standing at `x`. Points are [z, y], holes are [z, y, radius]. */
export function plate(points: [number, number][], thickness: number, paint: Paint, x: number, holes: [number, number, number][] = []): Group {
  const shape = new Shape(points.map(([z, y]) => new Vector2(-z, y)));
  for (const [z, y, radius] of holes) {
    const hole = new Path();
    hole.absarc(-z, y, radius, 0, Math.PI * 2);
    shape.holes.push(hole);
  }
  const geometry = new ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false, curveSegments: 12 });
  geometry.rotateY(Math.PI / 2);
  const group = solid(geometry, paint, null);
  group.position.x = x - thickness / 2;
  return group;
}

/** A roller with stripes, so you can see it turn. Turn it with rotation.x. */
export function roller(radius: number, length: number, paint: Paint, stripes: Paint, x: number, y: number, z: number): Group {
  const group = new Group();
  group.add(rod(radius, length, paint));
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2;
    const stripe = new Mesh(
      new BoxGeometry(length * 0.96, 0.07, radius * 0.42),
      typeof stripes === "string" ? mat(stripes) : stripes,
    );
    stripe.position.set(0, Math.cos(angle) * radius, Math.sin(angle) * radius);
    stripe.rotation.x = angle;
    group.add(stripe);
  }
  group.add(rod(0.12, length + 0.5, "#d5dbe0"));
  group.position.set(x, y, z);
  return group;
}

export function ball(radius: number, paint: Paint, x = 0, y = 0, z = 0, stretchX = 1, stretchY = 1, stretchZ = 1, segments = 20): Group {
  const rings = Math.round(segments * 0.8);
  const group = solid(
    new SphereGeometry(radius, segments, rings),
    paint,
    new SphereGeometry(radius + OUTLINE, segments, rings),
    0,
  );
  group.position.set(x, y, z);
  group.scale.set(stretchX, stretchY, stretchZ);
  return group;
}

/** Puts parts together in one group. */
export function group(...parts: Object3D[]): Group {
  const all = new Group();
  if (parts.length) all.add(...parts);
  return all;
}

/** Moves and turns a part, and gives it back. */
export function put<T extends Object3D>(part: T, x: number, y: number, z: number, turnX = 0, turnY = 0, turnZ = 0): T {
  part.position.set(x, y, z);
  part.rotation.set(turnX, turnY, turnZ);
  return part;
}

/** Since three r155 a light needs PI times more to give the brightness the prototype had. */
export const LIGHT = Math.PI;

/** Soft light from above and a warm sun with shadows. `size` is how far the shadows reach from the sun's target. */
export function lights(scene: Scene, size = 16): DirectionalLight {
  scene.add(new HemisphereLight("#ffffff", "#cfc4b2", 0.6 * LIGHT));
  const sun = new DirectionalLight("#fff3dc", 0.5 * LIGHT);
  sun.position.set(9, 20, 12);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 1, far: 70 });
  sun.shadow.bias = -0.002;
  sun.shadow.normalBias = 0.03;
  scene.add(sun, sun.target);
  return sun;
}

let refused: unknown = null;

/**
 * A renderer set up for these colors. Throws when the browser can't do WebGL, and then doesn't try again.
 * Call dispose() on it when you are done: that also gives its WebGL context back.
 */
export function makeRenderer(options: WebGLRendererParameters = {}): WebGLRenderer {
  if (refused) throw refused;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ antialias: true, ...options });
  } catch (error) {
    refused = error ?? new Error("No WebGL");
    throw error;
  }
  renderer.outputColorSpace = LinearSRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));

  const { render } = renderer;
  renderer.render = (scene, camera) => {
    // A mirror draws the scene once more in the middle of drawing it.
    const before = drawing;
    drawing = renderer;
    try {
      render.call(renderer, scene, camera);
    } finally {
      drawing = before;
    }
  };
  const { dispose } = renderer;
  renderer.dispose = () => {
    dispose.call(renderer);
    forget(renderer);
    if (!renderer.getContext().isContextLost()) renderer.forceContextLoss();
    // Asking again gives a warning in the console.
    renderer.forceContextLoss = () => {};
  };
  return renderer;
}

function disposeMaterial(material: Material) {
  if (shared.has(material)) return;
  if ("map" in material && material.map && typeof material.map === "object" && "dispose" in material.map)
    (material.map as { dispose(): void }).dispose();
  material.dispose();
}

/** Frees everything under this object that isn't shared, and takes it out of its scene. */
export function disposeTree(root: Object3D) {
  root.removeFromParent();
  root.traverse((object) => {
    if (!(object instanceof Mesh || object instanceof LineSegments)) return;
    if (!object.userData.sharedGeometry) (object.geometry as BufferGeometry).dispose();
    const material = object.material as Material | Material[];
    if (Array.isArray(material)) material.forEach(disposeMaterial);
    else disposeMaterial(material);
  });
}

let family: string | undefined;
/** The site's font for a canvas: `context.font = font(700, 40)`. next/font renames it, so the name is read from the page. */
export function font(weight: number, size: number): string {
  family ??=
    getComputedStyle(document.documentElement).getPropertyValue("--font-geist-sans").trim() ||
    getComputedStyle(document.body).fontFamily;
  return `${weight} ${size}px ${family}, Arial, sans-serif`;
}

/** Waits until canvases can use the site's font, but never longer than two seconds. */
export async function fontReady(): Promise<void> {
  const loading = [500, 600, 700, 800].map((weight) => document.fonts.load(font(weight, 40)));
  await Promise.race([Promise.allSettled(loading), new Promise((done) => setTimeout(done, 2000))]);
}
