import { PerspectiveCamera, Scene, type WebGLRenderer } from "three";
import { getBlock, type BlockSlot } from "../../_lib/blocks";
import { disposeTree, lights, makeRenderer } from "../kit";
import { buildBlock } from "./build";
import type { BlockModel } from "./types";

/** How far away each kind of block is looked at from, how high, and how far to the front. */
const VIEW: Record<BlockSlot, { far: number; y: number; z: number }> = {
  front: { far: 15, y: 0.4, z: 1.2 },
  middle: { far: 14, y: 0.4, z: 0 },
  rear: { far: 15, y: 1.8, z: 0 },
  sides: { far: 22, y: 2.6, z: 0 },
};
const IDLE_MS = 10_000;

type Booth = {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  models: Map<string, BlockModel>;
  shown: BlockModel | null;
};
let booth: Booth | null = null;
let closing: ReturnType<typeof setTimeout> | undefined;
let closingAt = 0;

function openBooth(): Booth {
  const renderer = makeRenderer({ alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  const scene = new Scene();
  lights(scene).shadow.mapSize.set(1024, 1024);
  return { renderer, scene, camera: new PerspectiveCamera(26, 1.45, 0.1, 100), models: new Map(), shown: null };
}

function closeWhenIdle() {
  const left = closingAt - Date.now();
  if (left > 0) {
    closing = setTimeout(closeWhenIdle, left);
    return;
  }
  closing = undefined;
  if (!booth) return;
  for (const { group } of booth.models.values()) disposeTree(group);
  disposeTree(booth.scene);
  booth.renderer.dispose();
  booth = null;
}

/**
 * Draws a block into an ordinary 2D canvas at the canvas's own size, on a clear background.
 * All cards share one hidden renderer. It starts with the first card and goes away when nothing has been drawn for a while.
 * Draws nothing for a block that no longer exists; throws when the browser can't do WebGL.
 */
export function drawBlock(canvas: HTMLCanvasElement, id: string, yaw = 0.6, time = 0) {
  const block = getBlock(id);
  const pen = canvas.getContext("2d");
  if (!pen) return;
  const { width, height } = canvas;
  pen.clearRect(0, 0, width, height);
  if (!block || !width || !height) return;

  booth ??= openBooth();
  closingAt = Date.now() + IDLE_MS;
  closing ??= setTimeout(closeWhenIdle, IDLE_MS);

  const { renderer, scene, camera, models } = booth;
  let model = models.get(id) ?? null;
  if (!model) {
    model = buildBlock(id);
    if (!model) return;
    models.set(id, model);
  }
  if (booth.shown !== model) {
    booth.shown?.group.removeFromParent();
    scene.add(model.group);
    booth.shown = model;
  }
  model.move(time, block.start);

  const { far, y, z } = VIEW[block.slot];
  camera.position.set(Math.sin(yaw) * far * 0.85, y + far * 0.52, z + Math.cos(yaw) * far * 0.85);
  camera.lookAt(0, y, z);
  if (camera.aspect !== width / height) {
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }
  const size = renderer.domElement;
  if (size.width !== width || size.height !== height) renderer.setSize(width, height, false);
  renderer.render(scene, camera);
  pen.drawImage(size, 0, 0, width, height);
}
