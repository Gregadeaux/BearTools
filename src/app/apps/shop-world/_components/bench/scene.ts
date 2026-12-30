import {
  BoxGeometry, Color, Group, MathUtils, Mesh, MeshBasicMaterial, PerspectiveCamera, Plane, Raycaster, Scene,
  SphereGeometry, Vector2, Vector3,
} from "three";
import { getBlock, SLOT_ORDER, type BlockSlot } from "../../_lib/blocks";
import type { BuildPart } from "../../_lib/types";
import { buildBase, buildBlock, SLOT_AT, SLOT_SIZE, type BlockModel } from "../../_three/blocks";
import { disposeTree, fontReady, ink, lights, makeRenderer, mat } from "../../_three/kit";
import { buildRoom, SKY } from "./room";
import { BALLS, ballAt, missedBy, planRun, type Robot, type Run } from "./run";

export type Verdict = { tone: "plain" | "good" | "bad"; text: string };

export type BenchOptions = {
  wall: string;
  /** Reduced motion: blocks appear in place, and nothing moves until someone runs the balls. */
  calm: boolean;
  /** A block on the robot was tapped. */
  onPick(slot: BlockSlot): void;
  /** A block from the shelf was dropped on its place. */
  onSnap(id: string): void;
  /** A block was dragged off the robot. */
  onTakeOff(slot: BlockSlot): void;
  onVerdict(verdict: Verdict): void;
  /** Balls in the box since the run began. */
  onScore(score: number): void;
};

export type BenchView = {
  parts: BuildPart[];
  running: boolean;
  /** Pulled apart, 0 to 1. */
  apart: number;
  /** The block you picked or snapped on yourself. Dragging it takes it off; dragging anything else turns the robot. */
  held: BlockSlot | null;
};

export type BenchScene = {
  show(view: BenchView): void;
  /** Dragging a block from the shelf. Positions are clientX and clientY. */
  dragFromShelf(id: string, x: number, y: number): void;
  drop(): void;
  cancelDrag(): void;
  dispose(): void;
};

type Placed = { id: string; model: BlockModel; from: Vector3; bornAt: number };
type Drag = { slot: BlockSlot; id: string; model: BlockModel; off: boolean; near: boolean };

const APART: Record<BlockSlot, readonly [number, number, number]> = {
  front: [0, 1, 6],
  middle: [0, 4.5, 0],
  rear: [0, 2, -5],
  sides: [0, 8, 0],
};
/** The height the camera looks at. High enough that the arc of the balls stays below the verdict. */
const LOOK_Y = 3.6;
const DROP_MS = 380;
const NEAR = 4.2;
const PAD = "#ffc548";
const PAD_NEAR = "#14a07c";

/** How far along a falling block is: it speeds up, lands, and gives a little shake. */
const fall = (k: number) => (k < 0.75 ? (k / 0.75) ** 2 : 1 - Math.sin((k - 0.75) * Math.PI * 4) * 0.012);

function scrollsAround(element: HTMLElement): boolean {
  for (let box = element.parentElement; box && box !== document.body; box = box.parentElement)
    if (box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY)) return true;
  return false;
}

/** Puts the bench in `host`. Throws when the browser can't do WebGL. */
export async function createBench(host: HTMLElement, options: BenchOptions): Promise<BenchScene> {
  await fontReady();
  const renderer = makeRenderer();
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "3D robot on a workbench. Drag or use the arrow keys to turn it, plus and minus to zoom.");
  Object.assign(canvas.style, { display: "block", width: "100%", height: "100%", touchAction: "none", cursor: "grab" });
  host.prepend(canvas);

  const scene = new Scene();
  scene.background = new Color(SKY);
  lights(scene, 18);
  const camera = new PerspectiveCamera(30, 1, 0.5, 200);
  const room = buildRoom(options.wall);
  scene.add(room.group, buildBase());

  const pads = new Map(
    SLOT_ORDER.map((slot) => {
      const [width, depth] = SLOT_SIZE[slot];
      const [x, y, z] = SLOT_AT[slot];
      const pad = new Mesh(
        new BoxGeometry(width, 0.12, depth),
        new MeshBasicMaterial({ color: PAD, transparent: true, opacity: 0.75 }),
      );
      pad.position.set(x, y + 0.2, z);
      pad.visible = false;
      scene.add(pad);
      return [slot, pad] as const;
    }),
  );
  const ballShape = new SphereGeometry(0.5, 20, 14);
  const ballInk = new SphereGeometry(0.54, 20, 14);
  const balls = Array.from({ length: BALLS }, () => {
    const mesh = new Mesh(ballShape, mat("#ffd235"));
    mesh.castShadow = true;
    const one = new Group().add(mesh, new Mesh(ballInk, ink.back));
    one.visible = false;
    scene.add(one);
    return one;
  });

  const placed = new Map<BlockSlot, Placed>();
  let view: BenchView = { parts: [], running: false, apart: 0, held: null };
  let drag: Drag | null = null;
  let dropAt: Vector3 | null = null;
  let run: Run = { points: [], length: 0, stop: null, shot: null };
  let runAt = 0;
  let score = 0;
  const landed = new Set<string>();
  let said = "";
  let yaw = 0.85;
  let pitch = 0.42;
  let distance = 38;
  let quietAt = 0;
  /** In a short window the bench scrolls. The wheel and a finger going up or down are for that then. */
  let scrolls = false;
  let frame = 0;

  const knobOf = (id: string) => view.parts.find((part) => part.block === id)?.knob ?? getBlock(id)?.start ?? 0.5;
  /** Draws for a little while, for changes that aren't an endless animation. */
  const wake = (ms = 700) => {
    quietAt = Math.max(quietAt, performance.now() + ms);
  };

  function say() {
    const missed = run.stop ?? (view.running ? missedBy(run) : null);
    const verdict: Verdict = missed
      ? { tone: "bad", text: missed }
      : !view.running
        ? { tone: "plain", text: "Ready. Run some balls through it." }
        : { tone: "good", text: score ? "It works. Balls are landing in the box." : "Balls are going through…" };
    const key = verdict.tone + verdict.text;
    if (key === said) return;
    said = key;
    options.onVerdict(verdict);
  }

  function restart() {
    runAt = performance.now();
    landed.clear();
    score = 0;
    options.onScore(0);
  }

  function plan() {
    const robot: Robot = {};
    for (const [slot, block] of placed) if (!(drag?.off && drag.slot === slot)) robot[slot] = block;
    const before = run;
    run = planRun(robot, knobOf);
    if (before.stop !== run.stop) restart();
    else landed.clear();
    say();
  }

  function show(next: BenchView) {
    const before = view;
    view = next;
    const wanted = new Map<BlockSlot, string>();
    for (const part of next.parts) {
      const block = getBlock(part.block);
      if (block) wanted.set(block.slot, block.id);
    }
    let changed = false;
    for (const [slot, block] of placed)
      if (wanted.get(slot) !== block.id) {
        disposeTree(block.model.group);
        placed.delete(slot);
        changed = true;
      }
    let nth = 0;
    for (const slot of SLOT_ORDER) {
      const id = wanted.get(slot);
      if (!id || placed.has(slot)) continue;
      const model = buildBlock(id);
      if (!model) continue;
      const [x, y, z] = SLOT_AT[slot];
      placed.set(slot, {
        id, model,
        from: dropAt ?? new Vector3(x, y + 9, z),
        bornAt: performance.now() + 130 * nth++,
      });
      scene.add(model.group);
      changed = true;
    }
    dropAt = null;
    if (changed || before.running !== next.running) restart();
    plan();
    wake(1200);
  }

  /* ---- pointing at things ---- */
  const ray = new Raycaster();
  const plane = new Plane();
  const hit = new Vector3();
  const target = new Vector3();
  const aim = (x: number, y: number) => {
    const rect = canvas.getBoundingClientRect();
    ray.setFromCamera(new Vector2(((x - rect.left) / rect.width) * 2 - 1, 1 - ((y - rect.top) / rect.height) * 2), camera);
    return x > rect.left && x < rect.right && y > rect.top && y < rect.bottom;
  };
  const blockUnder = (x: number, y: number): BlockSlot | null => {
    aim(x, y);
    let best: { slot: BlockSlot; distance: number } | null = null;
    for (const [slot, { model }] of placed) {
      const [first] = ray.intersectObject(model.group, true);
      if (first && (!best || first.distance < best.distance)) best = { slot, distance: first.distance };
    }
    return best?.slot ?? null;
  };

  function moveDrag(x: number, y: number) {
    if (!drag) return;
    const { slot, model } = drag;
    const pad = pads.get(slot)!;
    const [sx, sy, sz] = SLOT_AT[slot];
    model.group.visible = aim(x, y);
    drag.near = false;
    pad.visible = true;
    if (model.group.visible) {
      camera.getWorldDirection(plane.normal);
      plane.setFromNormalAndCoplanarPoint(plane.normal, target.set(sx, sy, sz));
      if (ray.ray.intersectPlane(plane, hit)) {
        drag.near = hit.distanceTo(target) < NEAR;
        model.group.position.copy(hit);
        if (drag.near) model.group.position.lerp(target.set(sx, sy + 1, sz), 0.75);
      }
    }
    pad.material.color.set(drag.near ? PAD_NEAR : PAD);
    wake();
  }

  function endDrag(): Drag | null {
    const ended = drag;
    drag = null;
    if (ended) pads.get(ended.slot)!.visible = false;
    wake();
    return ended;
  }

  function dragFromShelf(id: string, x: number, y: number) {
    if (drag?.id !== id) {
      const block = getBlock(id);
      const model = buildBlock(id);
      if (!block || !model) return;
      drag = { slot: block.slot, id, model, off: false, near: false };
      scene.add(model.group);
    }
    moveDrag(x, y);
  }

  function dropShelfDrag(snap: boolean) {
    const ended = endDrag();
    if (!ended || ended.off) return;
    const at = ended.model.group.position.clone();
    disposeTree(ended.model.group);
    if (!snap || !ended.near) return;
    const on = placed.get(ended.slot);
    if (on?.id === ended.id) {
      on.from = at;
      on.bornAt = performance.now();
    } else dropAt = at;
    options.onSnap(ended.id);
  }

  function dropLifted() {
    const ended = endDrag();
    const block = ended && placed.get(ended.slot);
    if (!block) return;
    block.model.group.visible = true;
    if (ended.near) {
      block.from = block.model.group.position.clone();
      block.bornAt = performance.now();
      plan();
    } else options.onTakeOff(ended.slot);
  }

  /* ---- turning, zooming and picking ---- */
  const fingers = new Map<number, { x: number; y: number }>();
  let moved = 0;
  let pinch = 0;
  let grabbed: BlockSlot | null = null;
  const spread = () => {
    const [a, b] = [...fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  const zoom = (by: number) => {
    distance = MathUtils.clamp(distance * by, 14, 70);
    wake();
  };
  const turn = (across: number, up: number) => {
    yaw += across;
    pitch = MathUtils.clamp(pitch + up, 0.05, 1.4);
    wake();
  };

  const onPointerDown = (event: PointerEvent) => {
    if (event.button) return;
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    canvas.setPointerCapture(event.pointerId);
    moved = fingers.size > 1 ? 99 : 0;
    if (fingers.size === 2) pinch = spread();
    const under = fingers.size === 1 && view.held ? blockUnder(event.clientX, event.clientY) : null;
    grabbed = under && under === view.held ? under : null;
    canvas.style.cursor = "grabbing";
  };
  const onPointerMove = (event: PointerEvent) => {
    const finger = fingers.get(event.pointerId);
    if (!finger) {
      if (view.held && event.pointerType === "mouse")
        canvas.style.cursor = blockUnder(event.clientX, event.clientY) === view.held ? "move" : "grab";
      return;
    }
    const across = event.clientX - finger.x;
    const down = event.clientY - finger.y;
    finger.x = event.clientX;
    finger.y = event.clientY;
    if (fingers.size === 2) {
      const now = spread();
      zoom(pinch / Math.max(1, now));
      pinch = now;
      return;
    }
    moved += Math.abs(across) + Math.abs(down);
    if (moved <= 5) return;
    const block = grabbed && placed.get(grabbed);
    if (grabbed && block) {
      if (!drag) {
        drag = { slot: grabbed, id: block.id, model: block.model, off: true, near: true };
        plan();
      }
      moveDrag(event.clientX, event.clientY);
    } else turn(-across * 0.008, down * 0.006);
  };
  const onPointerUp = (event: PointerEvent) => {
    fingers.delete(event.pointerId);
    canvas.style.cursor = "grab";
    grabbed = null;
    if (drag?.off) {
      dropLifted();
      return;
    }
    if (moved > 5 || event.type === "pointercancel") return;
    const slot = blockUnder(event.clientX, event.clientY);
    if (slot) options.onPick(slot);
  };
  const onWheel = (event: WheelEvent) => {
    // A trackpad's pinch comes in as a wheel with Ctrl.
    if (scrolls && !event.ctrlKey) return;
    event.preventDefault();
    zoom(Math.exp(event.deltaY * 0.001));
  };
  const KEYS: Record<string, () => void> = {
    ArrowLeft: () => turn(-0.12, 0),
    ArrowRight: () => turn(0.12, 0),
    ArrowUp: () => turn(0, 0.08),
    ArrowDown: () => turn(0, -0.08),
    "+": () => zoom(0.9),
    "=": () => zoom(0.9),
    "-": () => zoom(1.1),
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const act = event.ctrlKey || event.metaKey || event.altKey ? undefined : KEYS[event.key];
    if (!act) return;
    event.preventDefault();
    act();
  };

  /* ---- drawing ---- */
  function placeBlocks(now: number) {
    for (const [slot, { id, model, from, bornAt }] of placed) {
      const lifted = drag?.off === true && drag.slot === slot;
      if (!lifted) {
        const [x, y, z] = SLOT_AT[slot];
        const e = options.calm ? 1 : fall(MathUtils.clamp((now - bornAt) / DROP_MS, 0, 1));
        const [ox, oy, oz] = APART[slot];
        model.group.position.set(
          from.x + (x - from.x) * e + ox * view.apart,
          from.y + (y - from.y) * e + oy * view.apart,
          from.z + (z - from.z) * e + oz * view.apart,
        );
      }
      model.move(view.running ? now / 1000 : 0, knobOf(id));
    }
    if (drag && !drag.off) drag.model.move(options.calm ? 0 : now / 1000, knobOf(drag.id));
  }

  function placeBalls(now: number) {
    const showing = view.running && view.apart < 0.03;
    let more = 0;
    balls.forEach((one, i) => {
      const spot = showing ? ballAt(run, i, (now - runAt) / 1000) : null;
      one.visible = spot !== null;
      if (!spot) return;
      one.position.set(...spot.at);
      if (spot.landed && !landed.has(spot.landed)) {
        landed.add(spot.landed);
        more++;
      }
    });
    if (!more) return;
    score += more;
    options.onScore(score);
    say();
  }

  function draw(now: number) {
    placeBlocks(now);
    placeBalls(now);
    const shape = camera.aspect;
    const far = distance * (shape < 1 ? 1.25 : shape < 1.3 ? 1.2 : 1) * (1 + view.apart * 0.18);
    camera.position.set(
      Math.sin(yaw) * Math.cos(pitch) * far,
      LOOK_Y + Math.sin(pitch) * far,
      -3.4 + Math.cos(yaw) * Math.cos(pitch) * far,
    );
    camera.lookAt(0, LOOK_Y + view.apart * 1.5, -3.4 * (1 - view.apart * 0.6));
    room.look(camera.position.x, camera.position.z);
    renderer.render(scene, camera);
  }

  function loop(now: number) {
    frame = requestAnimationFrame(loop);
    if (view.running || drag || now < quietAt) draw(now);
  }
  const onVisibility = () => {
    cancelAnimationFrame(frame);
    if (document.hidden) return;
    wake();
    frame = requestAnimationFrame(loop);
  };
  const resize = () => {
    const { clientWidth: width, clientHeight: height } = host;
    if (!width || !height) return;
    scrolls = scrollsAround(host);
    canvas.style.touchAction = scrolls ? "pan-y" : "none";
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    draw(performance.now());
  };
  const sizes = new ResizeObserver(resize);
  sizes.observe(host);

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("keydown", onKeyDown);
  canvas.addEventListener("webglcontextrestored", () => wake());
  document.addEventListener("visibilitychange", onVisibility);
  onVisibility();

  return {
    show,
    dragFromShelf,
    drop: () => dropShelfDrag(true),
    cancelDrag: () => dropShelfDrag(false),
    dispose() {
      cancelAnimationFrame(frame);
      sizes.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      if (drag && !drag.off) disposeTree(drag.model.group);
      disposeTree(scene);
      renderer.dispose();
      canvas.remove();
    },
  };
}
