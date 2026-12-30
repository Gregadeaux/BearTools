// The two side rooms at the ends of the shop floor: small stalls with a striped awning.
import { BoxGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3 } from "three";
import { AREA_TINTS } from "../_lib/types";
import { ball, box, mat, put, rod, share } from "./kit";
import { target, type Obstacle, type Spot } from "./level";
import { fit, picture } from "./pictures";
import type { Go } from "./view";
import { HATS } from "./wardrobe";

export type Booth = {
  still: Group;
  pictures: Group;
  obstacles: Obstacle[];
  spot: Spot;
};

const W = 6.2;
const D = 3.4;
const H = 5;
const glass = share(new MeshBasicMaterial({ color: "#d9ecfb" }));
const shine = share(new MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.75 }));
const bulb = "#fff3c4";

/** Walls on three sides, a wooden floor, a striped awning and a sign. The open side looks towards +z. */
function stall(name: string, wall: string, stripe: string, x: number, z: number, turn: number, tip: string, go: Go): Booth {
  const inside = new Group();
  inside.add(
    box(W, 0.24, D, "#c98b4b", 0, 0.12, 0),
    box(W, H, 0.22, wall, 0, H / 2, -D / 2),
    box(0.22, H, D, wall, -W / 2, H / 2, 0),
    box(0.22, H, D, wall, W / 2, H / 2, 0),
    box(W + 0.5, 0.26, D + 0.4, stripe, 0, H + 0.1, 0),
  );
  const awning = new Group();
  const stripes = 8;
  const each = (W + 0.6) / stripes;
  for (let i = 0; i < stripes; i++) {
    const color = i % 2 ? "#fff" : stripe;
    const at = -W / 2 - 0.3 + each * (i + 0.5);
    awning.add(box(each - 0.02, 0.12, 1.5, color, at, 0, 0.7), rod(each / 2 - 0.02, 0.12, color, at, -0.02, 1.45, "y", 16));
  }
  inside.add(put(awning, 0, H + 0.1, D / 2 + 0.1, 0.5));
  inside.add(box(W * 0.86, 1.25, 0.3, "#14253b", 0, H + 0.95, D / 2 - 0.1));

  const pictures = new Group();
  const sign = picture(W * 0.82, 1.05, 512, (pen, w, h) => {
    pen.fillStyle = "#ffc548";
    pen.textAlign = "center";
    pen.fillText(fit(pen, name, w * 0.94, h * 0.72, 700), w / 2, h * 0.74);
  });
  sign.position.set(0, H + 0.95, D / 2 + 0.1);
  pictures.add(sign);

  const place = (group: Group) => put(group, x, 0, z, 0, turn);
  place(inside);
  place(pictures);
  inside.updateMatrix();
  const at = (px: number, pz: number) => new Vector3(px, 0, pz).applyMatrix4(inside.matrix);
  const door = at(0, D / 2 + 2);
  const click = target(W + 0.4, H + 1.6, D + 0.6, x, (H + 1.6) / 2, z, turn);
  return {
    still: inside,
    pictures,
    obstacles: [-W / 4, W / 4].map((px) => {
      const middle = at(px, 0);
      return { x: middle.x, z: middle.z, radius: 2.5 };
    }),
    spot: { target: click, tip, go, at: { x: door.x, z: door.z }, door: { x: door.x, z: door.z } },
  };
}

/** A small mirror with light bulbs around it. */
function mirror(x: number, y: number, z: number): Group {
  const group = new Group();
  group.add(box(1.9, 2.5, 0.16, "#ffc548", 0, 0, 0));
  const face = new Mesh(new PlaneGeometry(1.5, 2.1), glass);
  face.position.z = 0.1;
  const streak = new Mesh(new PlaneGeometry(0.22, 1.9), shine);
  streak.position.set(-0.25, 0, 0.11);
  streak.rotation.z = -0.42;
  group.add(face, streak);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) group.add(ball(0.11, bulb, side * 0.85, -0.9 + i * 0.6, 0.16, 1, 1, 1, 12));
  for (const px of [-0.35, 0.35]) group.add(ball(0.11, bulb, px, 1.14, 0.16, 1, 1, 1, 12));
  return put(group, x, y, z);
}

/** Clothes on hangers. */
export function rail(length: number, height: number, colors: readonly string[]): Group {
  const group = new Group();
  group.add(rod(0.05, length, "#b9c4cf", 0, height, 0));
  for (const side of [-1, 1]) {
    group.add(
      rod(0.06, height, "#b9c4cf", (side * length) / 2, height / 2, 0, "y"),
      box(0.14, 0.1, 0.9, "#3a4a61", (side * length) / 2, 0.05, 0),
    );
  }
  colors.forEach((color, i) => {
    const x = -length / 2 + ((i + 0.7) * length) / (colors.length + 0.4);
    group.add(
      box(0.16, 1.15, 0.8, color, x, height - 0.85, 0),
      box(0.13, 0.42, 0.3, color, x, height - 0.55, 0.5),
      box(0.05, 0.22, 0.05, "#3a4a61", x, height - 0.14, 0),
    );
  });
  return group;
}

export function dressing(x: number, z: number, turn: number): Booth {
  const booth = stall("Dressing room", AREA_TINTS[5][0], "#c92f45", x, z, turn, "Change your bear’s outfit", { to: "dressing" });
  const inside = booth.still;
  const back = -D / 2 + 0.2;
  inside.add(mirror(-1.3, 2.35, back + 0.05), put(rail(2.3, 2.35, ["#5b9bf0", "#ffc548", "#14a07c", "#a488f5"]), 1.55, 0.24, back + 0.75));
  // Hats on hooks above the rail.
  const hats = [HATS.top("#14253b", []), HATS.party("#f07fae", []), HATS.cap("#2459aa", [])];
  hats.forEach((hat, i) => {
    hat.scale.setScalar(0.62);
    inside.add(put(hat, 0.65 + i * 0.95, 3.35, back + 0.4, 0.15), rod(0.05, 0.3, "#8a5a33", 0.65 + i * 0.95, 3.5, back + 0.1, "z", 10));
  });
  inside.add(rod(1.05, 0.07, "#fbdce6", -1.3, 0.27, 0.35, "y", 32));
  return booth;
}

export function bench(x: number, z: number, turn: number): Booth {
  const booth = stall("Snap bench", AREA_TINTS[1][0], "#2459aa", x, z, turn, "Build a robot out of blocks", { to: "bench" });
  const inside = booth.still;
  const back = -D / 2 + 0.14;
  // The pegboard and its tools.
  inside.add(box(4.9, 1.75, 0.1, "#c98b4b", 0, 3.45, back));
  for (let i = 0; i < 9; i++)
    for (const y of [2.85, 4.05]) {
      const hole = new Mesh(new BoxGeometry(0.08, 0.08, 0.02), mat("#8a5a33"));
      hole.position.set(-2.1 + i * 0.52, y, back + 0.06);
      inside.add(hole);
    }
  const tools = back + 0.14;
  inside.add(
    // Hammer
    box(0.13, 1.05, 0.1, "#ffc548", -1.9, 3.35, tools), box(0.62, 0.24, 0.18, "#3a4a61", -1.9, 3.92, tools),
    // Wrench
    box(0.17, 0.95, 0.09, "#d5dbe0", -1, 3.4, tools), rod(0.24, 0.1, "#d5dbe0", -1, 3.92, tools, "z", 6),
    // Screwdriver
    rod(0.12, 0.45, "#e4572e", -0.2, 3.75, tools, "y", 12), rod(0.05, 0.65, "#d5dbe0", -0.2, 3.2, tools, "y", 10),
    // Saw
    box(1.05, 0.34, 0.06, "#d5dbe0", 1.1, 3.5, tools), box(0.36, 0.5, 0.12, "#14a07c", 1.8, 3.5, tools),
  );
  // The bench itself.
  const deck = 1.55;
  inside.add(box(5, 0.24, 1.5, "#e0a868", 0, deck, back + 0.85));
  for (const side of [-1, 1]) inside.add(box(0.3, deck, 1.2, "#8a5a33", side * 2.1, deck / 2 + 0.1, back + 0.85));
  // A robot someone is still building.
  const robot = new Group();
  robot.add(
    box(1.7, 0.36, 1, "#2459aa", 0, 0.34, 0),
    ...[-0.55, 0.55].flatMap((px) => [rod(0.2, 0.14, "#20221f", px, 0.2, 0.52, "z", 16), rod(0.2, 0.14, "#20221f", px, 0.2, -0.52, "z", 16)]),
    box(0.9, 0.7, 0.7, "#b9c4cf", 0, 0.87, 0),
    box(0.7, 0.42, 0.55, "#ffc548", 0.12, 1.5, 0),
    rod(0.03, 0.4, "#3a4a61", 0.12, 1.9, 0, "y", 8),
    ball(0.09, "#e4572e", 0.12, 2.12, 0, 1, 1, 1, 10),
    ball(0.08, "#20221f", -0.05, 1.53, 0.3, 1, 1, 1, 10),
    ball(0.08, "#20221f", 0.29, 1.53, 0.3, 1, 1, 1, 10),
    put(box(0.16, 0.75, 0.2, "#e4572e", 0, 0, 0), -0.62, 1, 0, 0, 0, 0.7),
  );
  inside.add(put(robot, -0.5, deck + 0.12, back + 0.95, 0, 0.25));
  // Its other arm and a few blocks are still lying around.
  inside.add(
    put(box(0.16, 0.75, 0.2, "#e4572e", 0, 0, 0), 1.1, deck + 0.22, back + 1.2, 0, 0.5, Math.PI / 2),
    box(0.5, 0.36, 0.5, "#a488f5", 1.85, deck + 0.3, back + 0.7),
    box(0.36, 0.3, 0.36, "#14a07c", -2, deck + 0.27, back + 1.1),
  );
  return booth;
}
