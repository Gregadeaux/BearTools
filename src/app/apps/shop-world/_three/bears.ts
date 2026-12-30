// A bear: a few balls, whatever it wears, and how it walks.
// The whole bear is one mesh for the shapes and one for the outline. Bones move the head, arms and legs,
// so a room of 50 bears stays quick, and bears in the same outfit share their geometry.
import {
  Bone,
  Box3,
  Group,
  LineSegments,
  Matrix4,
  Mesh,
  Skeleton,
  SkinnedMesh,
  Sphere,
  SphereGeometry,
  Vector3,
  type BufferGeometry,
  type Material,
} from "three";
import { COLORS, FURS, type Color, type Look } from "../_lib/look";
import { collect, insideOut, merge, only, painted, type Shape } from "./fuse";
import { ball, group, INK, ink, keep, letGo, solid } from "./kit";
import { cloth, EXTRAS, GLASSES, HATS, WIGS, withRoundness, type Spin } from "./wardrobe";

const colorOf = (id: Color) => COLORS.find(([one]) => one === id)?.[2] ?? COLORS[0][2];
const furOf = (id: Look["fur"]) => FURS.find(([one]) => one === id) ?? FURS[0];

const [, HEAD, LEFT_LEG, RIGHT_LEG, LEFT_ARM, RIGHT_ARM, SPINNER] = [0, 1, 2, 3, 4, 5, 6];
/** Where each bone rests, seen from the bear's feet. */
const REST: [number, number, number][] = [
  [0, 0, 0], [0, 2.1, 0], [-0.32, 0.3, 0], [0.32, 0.3, 0], [-0.78, 1.2, 0.1], [0.78, 1.2, 0.1],
];
/** Rounder balls up close, simpler ones for a bear that is small on the screen. */
export type Detail = "near" | "far" | "tiny";
/** Corners around the big balls (head and body) and the small ones, and how round clothes are. */
const CORNERS: Record<Detail, { big: number; small: number; clothes: number }> = {
  near: { big: 24, small: 24, clothes: 1 },
  far: { big: 16, small: 11, clothes: 0.6 },
  tiny: { big: 12, small: 7, clothes: 0.36 },
};
const BIG = 0.4;

type Body = {
  paint: BufferGeometry;
  /** Tiny bears have their outline in `paint`, which saves drawing half of the crowd a second time. */
  outline: BufferGeometry | null;
  /** Edge lines and see-through or printed parts, each with the bone it hangs on. */
  extras: { bone: number; geometry: BufferGeometry; material: Material; lines: boolean }[];
  spinner: { at: Vector3; speed: number } | null;
  /** The tip of the hat, or of the ears. */
  top: number;
  uses: number;
};
const bodies = new Map<string, Body>();

const eye = (radius: number, x: number, y: number, z: number, corners: number) => {
  const dot = solid(new SphereGeometry(radius, corners, Math.ceil(corners * 0.8)), INK, null, 0);
  dot.position.set(x, y, z);
  return dot;
};

function build(look: Look, detail: Detail): Body {
  const [, , fur, muzzle] = furOf(look.fur);
  const corners = CORNERS[detail];
  const eyes = Math.min(12, corners.small - 1);
  const round = (radius: number, paint: string | Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) =>
    ball(radius, paint, x, y, z, sx, sy, sz, radius > BIG ? corners.big : corners.small);
  const spins: Spin[] = [];

  const shirtColor = colorOf(look.shirtColor);
  const body = group(round(0.72, look.shirt === "plain" ? shirtColor : cloth(look.shirt, shirtColor), 0, 1.1, 0, 1, 1, 0.88));
  const head = group(
    round(0.66, fur, 0, 0, 0, 1.08, 0.95, 0.95),
    round(0.24, fur, -0.52, 0.5, -0.05),
    round(0.24, fur, 0.52, 0.5, -0.05),
    round(0.12, muzzle, -0.52, 0.52, 0.17),
    round(0.12, muzzle, 0.52, 0.52, 0.17),
    round(0.28, muzzle, 0, -0.16, 0.5, 1.2, 0.85, 0.8),
    eye(0.09, 0, -0.04, 0.76, eyes),
    eye(0.075, -0.25, 0.12, 0.58, eyes),
    eye(0.075, 0.25, 0.12, 0.58, eyes),
  );
  if (look.wig !== "none") head.add(WIGS[look.wig](colorOf(look.wigColor), spins));
  if (look.hat !== "none") {
    const hat = HATS[look.hat](colorOf(look.hatColor), spins);
    if (look.wig !== "none") {
      hat.scale.setScalar(1.08);
      if (look.wig !== "swirl") hat.position.y += 0.02;
    }
    head.add(hat);
  }
  if (look.glasses !== "none") head.add(GLASSES[look.glasses](colorOf(look.glassesColor), spins));
  for (const extra of look.extra) {
    const { on, make } = EXTRAS[extra];
    (on === "head" ? head : body).add(make(colorOf(look.extraColor), spins));
  }
  const top = REST[HEAD][1] + new Box3().setFromObject(head).max.y;
  const parts = [
    body,
    head,
    group(round(0.3, fur, 0, 0, 0, 1, 1.1, 1.2)),
    group(round(0.3, fur, 0, 0, 0, 1, 1.1, 1.2)),
    group(round(0.24, fur, 0, 0, 0, 1, 1.6, 1)),
    group(round(0.24, fur, 0, 0, 0, 1, 1.6, 1)),
  ];

  let spinner: Body["spinner"] = null;
  const spin = spins[0];
  if (spin) {
    head.updateMatrixWorld(true);
    spinner = { at: spin.part.getWorldPosition(new Vector3()), speed: spin.speed };
    spin.part.removeFromParent();
    parts.push(group(...spin.part.children));
  }

  const shapes: Shape[] = [];
  const bones: number[] = [];
  const extras: Body["extras"] = [];
  parts.forEach((part, bone) => {
    const found = collect(part);
    const lines = detail === "tiny" ? null : merge(only(found, "line"));
    if (lines) extras.push({ bone, geometry: lines, material: ink.line, lines: true });
    for (const shape of found) {
      if (shape.kind === "line") {
        shape.geometry.dispose();
        continue;
      }
      shapes.push(shape);
      bones.push(bone);
    }
    // What is left has a material of its own: printed shirts and clear glasses.
    part.updateMatrixWorld(true);
    part.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const geometry = (object.geometry as BufferGeometry).clone().applyMatrix4(object.matrixWorld);
      extras.push({ bone, geometry, material: object.material as Material, lines: false });
    });
  });
  const pick = (kind: Shape["kind"]) => merge(only(shapes, kind), bones.filter((_, i) => shapes[i].kind === kind));
  const together = detail === "tiny";
  const paint = (together ? merge(shapes.map(insideOut), bones) : pick("paint")) as BufferGeometry;
  const outline = together ? null : pick("ink");
  const result = { paint, outline, extras, spinner, top, uses: 0 };
  for (const geometry of [paint, outline, ...extras.map((extra) => extra.geometry)]) if (geometry) keep(geometry);
  new Set(shapes.map((shape) => shape.geometry)).forEach((geometry) => geometry.dispose());
  return result;
}

function take(key: string, look: Look, detail: Detail): Body {
  let body = bodies.get(key);
  if (!body) bodies.set(key, (body = withRoundness(CORNERS[detail].clothes, () => build(look, detail))));
  body.uses++;
  return body;
}

function giveBack(key: string) {
  const body = bodies.get(key);
  if (!body || --body.uses > 0) return;
  bodies.delete(key);
  letGo(body.paint);
  if (body.outline) letGo(body.outline);
  for (const { geometry } of body.extras) letGo(geometry);
}

/** Big enough for every hat and backpack, so nobody has to measure. */
const REACH = new Sphere(new Vector3(0, 2, 0), 3);

export type Bear = {
  /** Place and turn this one. */
  group: Group;
  /** Your own size on top of the usual one, for popping in and out. */
  setSize(size: number): void;
  /** Returns whether anything changed. */
  dress(look: Look): boolean;
  /**
   * Moves the legs when walking and nods a little when standing.
   * `up`: it looks at something that is this much higher, in radians, and tilts its head or leans over now and then.
   */
  step(time: number, walking: boolean, up?: number): void;
  /** A small happy jump, starting now. */
  hop(time: number): void;
  /** Leaves out the thin edge lines, for bears in a crowd. */
  setPlain(plain: boolean): void;
  /** How finely it is made. Changing this takes a few milliseconds. */
  readonly detail: Detail;
  setDetail(detail: Detail): void;
  /** Where a name tag goes. */
  readonly top: number;
  dispose(): void;
};

const SIZE = 0.92;
const HOP_SECONDS = 0.42;

/** Zero most of the time, and now and then a slow swing to one side and back. */
const now = (time: number, pace: number) => {
  const wave = Math.sin(time * pace * 2);
  return Math.sign(wave) * Math.max(0, Math.abs(wave) - 0.75) * 4;
};

export function makeBear(first: Look, firstDetail: Detail = "near"): Bear {
  let look = first;
  let detail = firstDetail;
  const outer = new Group();
  const inner = new Group();
  outer.add(inner);
  inner.scale.setScalar(SIZE);

  let key = "";
  let plain = false;
  let hopFrom = -Infinity;
  let skeleton: Skeleton | null = null;
  let bones: Bone[] = [];
  let lines: LineSegments[] = [];
  let spinSpeed = 0;
  let top = 0;

  const undress = () => {
    skeleton?.dispose();
    skeleton = null;
    inner.clear();
    if (key) giveBack(key);
    key = "";
  };

  const dress = (next: Look) => {
    look = next;
    const nextKey = `${detail} ${JSON.stringify(next)}`;
    if (nextKey === key) return false;
    // Take the new outfit before giving back the old one, so shared parts aren't made twice.
    const body = take(nextKey, next, detail);
    undress();
    key = nextKey;
    top = body.top;

    bones = REST.map(([x, y, z]) => {
      const bone = new Bone();
      bone.position.set(x, y, z);
      return bone;
    });
    spinSpeed = 0;
    if (body.spinner) {
      const bone = new Bone();
      bone.position.copy(body.spinner.at);
      bones[HEAD].add(bone);
      bones.push(bone);
      spinSpeed = body.spinner.speed;
    }
    inner.add(...bones.filter((bone) => !bone.parent));
    // Every shape is modeled around its own bone, so the resting pose needs no correction.
    skeleton = new Skeleton(bones, bones.map(() => new Matrix4()));
    const skin = (geometry: BufferGeometry, material: Material, shadows: boolean) => {
      const mesh = new SkinnedMesh(geometry, material);
      mesh.boundingSphere = REACH;
      mesh.castShadow = mesh.receiveShadow = shadows;
      inner.add(mesh);
      if (skeleton) mesh.bind(skeleton, new Matrix4());
    };
    // Tiny bears stand on a simple shadow of their own, made by the crowd.
    const shadows = detail !== "tiny";
    skin(body.paint, painted, shadows);
    if (body.outline) skin(body.outline, ink.back, false);
    lines = [];
    for (const extra of body.extras) {
      if (extra.lines) {
        const line = new LineSegments(extra.geometry, extra.material);
        line.visible = !plain;
        lines.push(line);
        bones[extra.bone].add(line);
      } else {
        const mesh = new Mesh(extra.geometry, extra.material);
        mesh.castShadow = mesh.receiveShadow = shadows && !extra.material.transparent;
        bones[extra.bone].add(mesh);
      }
    }
    return true;
  };
  dress(first);

  return {
    group: outer,
    setSize: (size) => outer.scale.setScalar(Math.max(0.001, size)),
    dress,
    step(time, walking, up) {
      const swing = walking ? Math.sin(time * 11) * 0.3 : 0;
      bones[LEFT_LEG].position.z = swing;
      bones[RIGHT_LEG].position.z = -swing;
      bones[LEFT_ARM].position.z = 0.1 - swing * 0.7;
      bones[RIGHT_ARM].position.z = 0.1 + swing * 0.7;
      const looking = up !== undefined && !walking;
      // Mostly still. Then a tilt of the head, and at another moment a lean to the side.
      const tilt = looking ? now(time, 0.31) * 0.26 : 0;
      const lean = looking ? now(time, 0.19) * 0.11 : 0;
      bones[HEAD].rotation.x = looking ? -up : 0;
      bones[HEAD].rotation.z = walking ? 0 : Math.sin(time * 1.3) * 0.04 + tilt;
      inner.rotation.z = lean;
      if (bones[SPINNER]) bones[SPINNER].rotation.y = time * spinSpeed;
      const hop = (time - hopFrom) / HOP_SECONDS;
      const jump = hop >= 0 && hop < 1 ? Math.sin(hop * Math.PI) * 0.45 : 0;
      inner.position.y = (walking ? Math.abs(Math.sin(time * 11)) * 0.12 : 0) + jump;
    },
    hop(time) {
      hopFrom = time;
    },
    setPlain(next) {
      plain = next;
      for (const line of lines) line.visible = !next;
    },
    get detail() {
      return detail;
    },
    setDetail(next) {
      detail = next;
      dress(look);
    },
    get top() {
      return top * SIZE + 0.32;
    },
    dispose() {
      undress();
      outer.removeFromParent();
    },
  };
}
