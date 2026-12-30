// The little workshop around the bench: bench, box, two walls, tools and a shelf.
import { BoxGeometry, Mesh, PlaneGeometry, TorusGeometry, type Group } from "three";
import { fuse } from "../../_three/fuse";
import { ball, box, font, group, mat, OUTLINE, put, rod, solid } from "../../_three/kit";
import { picture } from "../../_three/pictures";
import { BOX_Z } from "./run";

export const SKY = "#bcd3ea";
const NAVY = "#14253b";
const GOLD = "#ffc548";
const FLOOR_Y = -9.5;
const BACK_Z = -31;
const LEFT_X = -21;
const WALL_TOP = 7;

const sign = (words: string) =>
  group(
    box(12.2, 2.2, 0.3, GOLD),
    put(
      picture(11.8, 1.9, 1024, (pen, w, h) => {
        pen.fillStyle = GOLD;
        pen.fillRect(0, 0, w, h);
        pen.fillStyle = NAVY;
        pen.font = font(800, h * 0.62);
        pen.textAlign = "center";
        pen.fillText(words, w / 2, h * 0.72);
      }),
      0, 0, 0.2,
    ),
  );

function pegboard() {
  const holes = picture(17, 5.8, 1024, (pen, w, h) => {
    pen.fillStyle = "#e9cf9f";
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = "#c9a368";
    for (let x = 0.5; x < 24; x++)
      for (let y = 0.5; y < 8; y++) {
        pen.beginPath();
        pen.arc((x * w) / 24, (y * h) / 8, w / 260, 0, Math.PI * 2);
        pen.fill();
      }
  });
  const steel = "#b9c4cf";
  const wrench = group(
    box(0.42, 3, 0.2, steel, 0, 0, 0),
    put(solid(new TorusGeometry(0.42, 0.17, 8, 20), steel, new TorusGeometry(0.42, 0.17 + OUTLINE, 8, 20), 0), 0, -1.85, 0),
    box(0.3, 0.8, 0.2, steel, -0.36, 1.85, 0),
    box(0.3, 0.8, 0.2, steel, 0.36, 1.85, 0),
    box(1, 0.4, 0.2, steel, 0, 1.4, 0),
  );
  const hammer = group(
    box(0.36, 3.6, 0.3, "#c98b4b", 0, -0.4, 0),
    box(1.9, 0.75, 0.6, "#3a4a61", 0.1, 1.7, 0),
    box(0.3, 0.95, 0.7, "#5b9bf0", 1.15, 1.7, 0),
  );
  const driver = (color: string) =>
    group(rod(0.3, 1.5, color, 0, 1, 0, "y", 12), rod(0.09, 2.1, steel, 0, -0.75, 0, "y", 8));
  const saw = group(
    box(3.4, 0.24, 0.16, "#2459aa", 0, 1, 0),
    box(0.24, 1.5, 0.16, "#2459aa", 1.6, 0.35, 0),
    box(3.3, 0.16, 0.1, steel, 0, -0.35, 0),
    box(0.5, 1.6, 0.4, GOLD, -1.7, 0.3, 0),
  );
  const tape = group(
    rod(0.85, 0.5, "#e4572e", 0, 0, 0, "z", 28),
    rod(0.42, 0.62, "#fff3d0", 0, 0, 0, "z", 24),
  );
  return group(
    box(17.4, 6.2, 0.3, "#8a5a33", 0, 0, 0),
    put(holes, 0, 0, 0.21),
    put(wrench, -7, 0.1, 0.4, 0, 0, 0.08),
    put(hammer, -4.6, 0.2, 0.5),
    put(driver("#e4572e"), -2.2, 0.4, 0.5),
    put(driver("#14a07c"), -1.2, 0.4, 0.5),
    put(driver("#a488f5"), -0.2, 0.4, 0.5),
    put(saw, 3, 1.1, 0.4),
    put(tape, 6.9, 1.4, 0.5),
    put(wrench.clone(), 6.4, -1.4, 0.4, 0, 0, Math.PI / 2 - 0.05),
  );
}

function shelf() {
  const bin = (color: string, x: number) =>
    group(
      box(2.3, 1.3, 1.9, color, x, 0.8, 0.2),
      box(1.5, 0.5, 0.06, "#fff", x, 0.85, 1.2),
    );
  const spool = (x: number) =>
    group(
      rod(0.95, 0.2, "#fff", x, 1.08, 0.2, "x", 28),
      rod(0.68, 0.9, "#14a07c", x + 0.5, 1.08, 0.2, "x", 28),
      rod(0.95, 0.2, "#fff", x + 1, 1.08, 0.2, "x", 28),
    );
  return group(
    box(17, 0.35, 2.6, "#c98b4b", 0, 0, 0),
    ...[-6.8, 0, 6.8].map((x) => box(0.3, 1.2, 1.9, "#8a5a33", x, -0.7, -0.3)),
    bin("#cee5ff", -6.9),
    bin("#c7e9d9", -4.2),
    bin("#ffd4c4", -1.5),
    bin("#ddd5ff", 1.2),
    spool(3.4),
    ball(0.75, "#ffd235", 6.7, 0.95, 0.3),
  );
}

function bench() {
  const wood = "#e3b87c";
  const legs = [-13.4, 13.4].flatMap((x) =>
    [-25, 11].map((z) => box(1.6, -FLOOR_Y - 1, 1.6, "#b98a4c", x, (FLOOR_Y - 1) / 2, z)),
  );
  const planks = [-2, -1, 0, 1, 2].map((i) =>
    put(new Mesh(new BoxGeometry(0.05, 0.02, 40), mat("#b98a4c")), i * 5.2, -0.03, -7),
  );
  return group(box(30, 1, 40, wood, 0, -0.55, -7), ...planks, ...legs, box(26, 0.8, 0.8, "#b98a4c", 0, -7, -25));
}

function goal() {
  const wood = "#c98b4b";
  return put(
    group(
      box(5, 0.2, 3.6, wood, 0, 0.1, 0),
      box(0.2, 2.6, 3.6, wood, -2.4, 1.3, 0),
      box(0.2, 2.6, 3.6, wood, 2.4, 1.3, 0),
      box(5, 2.6, 0.2, wood, 0, 1.3, -1.7),
      box(5, 2.6, 0.2, wood, 0, 1.3, 1.7),
    ),
    0, 0, BOX_Z,
  );
}

/** A wall along x, with the navy skirting and gold rail every shop wall has. */
function wall(length: number, color: string) {
  const middle = (WALL_TOP + FLOOR_Y) / 2;
  return group(
    box(length, WALL_TOP - FLOOR_Y, 0.6, color, 0, middle, 0),
    box(length, 0.6, 0.75, GOLD, 0, WALL_TOP + 0.2, 0),
    box(length, 1, 0.7, NAVY, 0, FLOOR_Y + 0.5, 0),
  );
}

export type Room = {
  group: Group;
  /** Hides a wall you would otherwise look at from behind, so nothing ever stands in front of the robot. */
  look(cameraX: number, cameraZ: number): void;
};

export function buildRoom(wallColor: string): Room {
  const back = group(
    wall(46, wallColor),
    put(shelf(), 7, 2.2, 1.6),
  );
  back.position.set(LEFT_X + 23, 0, BACK_Z);
  const tools = put(pegboard(), 5, 0.1, 0.5);
  tools.scale.setScalar(0.7);
  // The left wall, because the balls fly past the back one when you walk in.
  const left = group(wall(46, wallColor), put(sign("Snap bench"), 5, 3.5, 0.5), tools);
  left.position.set(LEFT_X, 0, BACK_Z + 23);
  left.rotation.y = Math.PI / 2;

  const floor = put(box(46, 1, 46, "#efe6d2"), LEFT_X + 23, FLOOR_Y - 0.5, BACK_Z + 23);
  const shade = put(new Mesh(new PlaneGeometry(30, 40), mat("#d9ccb0")), 0.8, FLOOR_Y + 0.02, -8, -Math.PI / 2);
  const all = group(fuse(group(floor, bench(), goal())), shade, fuse(back), fuse(left));
  return {
    group: all,
    look(cameraX, cameraZ) {
      back.visible = cameraZ > BACK_Z;
      left.visible = cameraX > LEFT_X;
    },
  };
}
