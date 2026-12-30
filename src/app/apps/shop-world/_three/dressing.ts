// The Dressing room: your bear on a podium in front of a mirror that shows its back.
import { Group, MeshLambertMaterial, PlaneGeometry, ShaderMaterial, Vector3, type PerspectiveCamera } from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { rail } from "./booths";
import { fuse } from "./fuse";
import { ball, box, disposeTree, put, rod, share } from "./kit";
import type { Level } from "./level";
import { HATS } from "./wardrobe";

const ANGLE = 26;
const PODIUM = 0.5;
/** How wide a bear is with its arms. */
const WIDE = 2.5;
/** Walls that glow a little, like in lamp light. */
const plasterWarm = share(new MeshLambertMaterial({ color: "#fff0dd", emissive: "#ffdfb8", emissiveIntensity: 0.2 }));

/** The page lays the closet over the right 55% on wide screens and over the lower 58% on narrow ones. */
const NARROW = "(max-width: 720px)";
const FREE_WIDTH = 0.45;
const FREE_HEIGHT = 0.42;
/** The page's own buttons, in pixels from the top and the bottom of the free part. */
const BUTTONS = { wide: { top: 46, bottom: 60 }, slim: { top: 60, bottom: 0 } };

const SHELF = 4;
const MIRROR = { x: -1.75, y: 2.75, z: -2.9, width: 3.2, height: 4.3, turn: 0.42 };

export function buildDressing(): Level {
  const root = new Group();
  const still = new Group();
  still.add(
    // Floor boards, wall and skirting
    ...Array.from({ length: 20 }, (_, i) => box(26, 0.5, 1.2, i % 2 ? "#e5b97f" : "#e0b075", 0, -0.25, -6 + i * 1.2)),
    box(26, 13, 0.4, plasterWarm, 0, 6.5, -6.6),
    box(26, 2.4, 0.5, "#ffd3bf", 0, 1.2, -6.6),
    box(26, 0.22, 0.62, "#ffc548", 0, 2.5, -6.6),
    // Rug and podium
    rod(4.3, 0.06, "#ddd5ff", 0, 0.03, 0, "y", 48),
    rod(3.7, 0.06, "#fbdce6", 0, 0.06, 0, "y", 48),
    rod(1.55, PODIUM - 0.12, "#fff", 0, (PODIUM - 0.12) / 2, 0, "y", 40),
    rod(1.65, 0.14, "#ffc548", 0, PODIUM - 0.07, 0, "y", 40),
  );

  // The mirror: a gold frame with light bulbs around real glass.
  const frame = new Group();
  frame.add(box(MIRROR.width + 0.6, MIRROR.height + 0.6, 0.2, "#ffc548", 0, 0, -0.24));
  const bulbs = 7;
  for (let i = 0; i < bulbs; i++) {
    const y = -MIRROR.height / 2 + (i * MIRROR.height) / (bulbs - 1);
    for (const side of [-1, 1]) frame.add(ball(0.15, "#fff6d6", side * (MIRROR.width / 2 + 0.15), y, 0.08, 1, 1, 1, 14));
  }
  for (const x of [-0.8, 0, 0.8]) frame.add(ball(0.15, "#fff6d6", x, MIRROR.height / 2 + 0.15, 0.08, 1, 1, 1, 14));
  still.add(put(frame, MIRROR.x, MIRROR.y, MIRROR.z, 0, MIRROR.turn));
  const pixels = Math.min(2, window.devicePixelRatio || 1);
  const glass = new Reflector(new PlaneGeometry(MIRROR.width, MIRROR.height), {
    textureWidth: 640 * pixels,
    textureHeight: 640 * pixels,
    clipBias: 0.003,
    color: 0x86898c,
  });
  put(glass, MIRROR.x, MIRROR.y, MIRROR.z, 0, MIRROR.turn);
  root.add(glass);

  // Clothes, a shelf with hats, and a pile of hat boxes.
  still.add(put(rail(4.6, 2.75, ["#5b9bf0", "#ffc548", "#14a07c", "#e4572e", "#a488f5", "#2459aa"]), 3.4, 0, -4.9, 0, -0.12));
  still.add(box(4.8, 0.18, 1, "#c98b4b", 3.3, SHELF, -6));
  for (const x of [1.4, 5.2]) still.add(box(0.16, 0.7, 0.7, "#8a5a33", x, SHELF - 0.4, -6.1));
  const hats = [HATS.top("#14253b", []), HATS.crown("#ffc548", []), HATS.wizard("#a488f5", []), HATS.hard("#e4572e", [])];
  const sits = [0.36, 0.36, 0.36, 0.22];
  hats.forEach((hat, i) => {
    hat.scale.setScalar(0.72);
    still.add(put(hat, 1.65 + i * 1.15, SHELF + 0.1 - sits[i], -5.9));
  });
  const boxes: [number, string, string][] = [[0.85, "#5b9bf0", "#fff"], [0.7, "#f07fae", "#ffc548"], [0.52, "#14a07c", "#fff"]];
  let y = 0;
  boxes.forEach(([radius, color, ribbon], i) => {
    const x = 2.35 + (i % 2) * 0.12;
    still.add(
      rod(radius, 0.62, color, x, y + 0.31, -2.6, "y", 28),
      rod(radius + 0.06, 0.2, ribbon, x, y + 0.68, -2.6, "y", 28),
    );
    y += 0.8;
  });
  root.add(fuse(still));

  const narrow = window.matchMedia(NARROW);
  let turned = 0.3;
  let bear: Group | null = null;
  let shownTop = 0;
  const eye = new Vector3();
  return {
    root,
    bounds: { x: 4, back: 4, front: 4 },
    obstacles: [],
    spots: [],
    view: { follow: 0, y: 2.4, z: 0, far: 13, slimFar: 13, yaw: 0, pitch: 0.1 },
    start: { x: 0, z: 0, spots: 0, free: () => true },
    shade: 12,
    pose: {
      place(group) {
        bear = group;
        group.position.set(0, PODIUM, 0);
        group.rotation.y = turned;
      },
      turn(by) {
        turned += by;
        if (bear) bear.rotation.y = turned;
      },
      aim(camera: PerspectiveCamera, width, height, top, seconds) {
        const slim = narrow.matches;
        const buttons = slim ? BUTTONS.slim : BUTTONS.wide;
        const freeWidth = slim ? width : width * FREE_WIDTH;
        const freeHeight = Math.max(80, (slim ? height * FREE_HEIGHT : height) - buttons.top - buttons.bottom);
        // A bit to the right, so the mirror on the left shows your back.
        const middleX = freeWidth * (slim ? 0.55 : 0.6);
        const middleY = buttons.top + freeHeight / 2;
        // Steps back for a tall hat, and comes closer without one.
        shownTop = shownTop ? shownTop + (top - shownTop) * Math.min(1, seconds * 5) : top;
        // How much of the world the whole canvas shows from top to bottom, so the bear fills the free part.
        const tall = Math.max(((shownTop + 0.4) / 0.9) * (height / freeHeight), (WIDE / (0.66 * freeWidth)) * height);
        const far = tall / 2 / Math.tan((ANGLE * Math.PI) / 360);
        camera.fov = ANGLE;
        camera.aspect = width / height;
        camera.setViewOffset(width, height, width / 2 - middleX, height / 2 - middleY, width, height);
        const middle = PODIUM + shownTop / 2;
        eye.set(0, middle + far * 0.1, far);
        camera.position.copy(eye);
        camera.lookAt(0, middle, 0);
        camera.updateMatrixWorld();
      },
      guests: [
        { x: 1.55, z: -4, turn: -0.3 },
        { x: 3.9, z: -3.2, turn: -0.5 },
        { x: -4.3, z: -1.4, turn: 0.7 },
        { x: 5.6, z: -4, turn: -0.6 },
        { x: 5.4, z: -1.6, turn: -0.7 },
        { x: -6, z: -3, turn: 0.7 },
      ],
    },
    tick: () => false,
    dispose() {
      glass.getRenderTarget().dispose();
      if (glass.material instanceof ShaderMaterial) glass.material.dispose();
      disposeTree(root);
    },
  };
}
