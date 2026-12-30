import { PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import type { Look, Slot } from "../_lib/look";
import { makeBear, type Bear } from "./bears";
import { disposeTree, lights, makeRenderer } from "./kit";
import type { LookThumbnail } from "./view";

const WIDTH = 352;
const HEIGHT = 300;
const IDLE_MS = 15_000;
const KEEP = 300;

/** What to look at: how far the bear is turned, how high the camera looks, and from how far. */
const FRAME: Record<Slot | "fur", { turn: number; y: number; far: number }> = {
  fur: { turn: 0.35, y: 2.15, far: 4.6 },
  shirt: { turn: 0.35, y: 1.35, far: 6 },
  hat: { turn: 0.35, y: 2.15, far: 6.6 },
  wig: { turn: 0.7, y: 2.15, far: 6.6 },
  glasses: { turn: 0.35, y: 2.15, far: 4.6 },
  extra: { turn: 0.35, y: 1.35, far: 7.4 },
};
/** Capes and backpacks are seen from behind. */
const FROM_BEHIND = 2.6;

type Booth = { renderer: WebGLRenderer; scene: Scene; camera: PerspectiveCamera; bear: Bear };
let booth: Booth | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
const taken = new Map<string, string>();

function open(look: Look): Booth {
  const renderer = makeRenderer({ alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = false;
  renderer.setSize(WIDTH, HEIGHT, false);
  const scene = new Scene();
  lights(scene, 6);
  const bear = makeBear(look);
  bear.step(0, false);
  scene.add(bear.group);
  return { renderer, scene, camera: new PerspectiveCamera(26, WIDTH / HEIGHT, 0.1, 60), bear };
}

function close() {
  if (!booth) return;
  booth.bear.dispose();
  disposeTree(booth.scene);
  booth.renderer.dispose();
  booth = null;
}

export const lookThumbnail: LookThumbnail = (look, slot) => {
  const key = `${slot} ${JSON.stringify(look)}`;
  const had = taken.get(key);
  if (had) return had;

  booth ??= open(look);
  clearTimeout(closing);
  closing = setTimeout(close, IDLE_MS);

  const { renderer, scene, camera, bear } = booth;
  const { turn, y, far } = FRAME[slot];
  const behind = slot === "extra" && look.extra.some((extra) => extra === "pack" || extra === "cape");
  bear.dress(look);
  bear.group.rotation.y = behind ? FROM_BEHIND : turn;
  camera.position.set(0, y + far * 0.13, far);
  camera.lookAt(0, y, 0);
  renderer.render(scene, camera);

  const picture = renderer.domElement.toDataURL();
  taken.set(key, picture);
  if (taken.size > KEEP) taken.delete(taken.keys().next().value ?? "");
  return picture;
};
