// The shop floor: a circle for every subsystem, and a side room at each end.
import {
  CylinderGeometry, Group, Mesh, MeshBasicMaterial, PlaneGeometry, Vector3,
} from "three";
import { family as makeFamily, type Family } from "../_lib/ideas";
import { areaTint, SHOP_WALLS, type Area, type Piece, type ShopData } from "../_lib/types";
import { many, questions } from "../_lib/words";
import { bench, dressing, type Booth } from "./booths";
import { fuse } from "./fuse";
import { covers, gather, type Gathering, type Sight, type Worth } from "./gather";
import { box, disposeTree, font, INK, mat, share } from "./kit";
import { ease, pedestal, target, type Level, type Obstacle, type Pedestal, type Spot } from "./level";
import { drawCard, fit, lines, picture, type Photos } from "./pictures";
import type { Point } from "./walk";

const FLOORS = ["#efe6d2", "#e9e4da"] as const;
const WALL_Z = -13;
/** More subsystems than this stand in two rows. */
const ONE_ROW = 5;
const GAP = 2;
/** The floor goes on this far past the outer circles, which leaves room for the side rooms. */
const ENDS = 7.5;
/** The side rooms are turned this much towards the middle. */
const BOOTH_TURN = 0.42;
/** How much floor a bear and its name hide behind them. */
const HIDES = 5;
/** Half a bear, and a little air. */
const HALF_BEAR = 1.2;
/** Where the camera looks, and from which side. */
const LOOK_Y = 1.6;
const YAW = 0.12;
/** The camera is at least and at most this far away, on any screen. */
const FARS = [36, 160];
/** A phone shows this much floor in front of where the camera looks. */
const PHONE_FRONT = 13;

/** Nobody stands farther out than this around a circle. */
const RIM = 6;

/** How wide the text in a circle is. */
const textWidth = (radius: number) => Math.min(8, radius * 1.75);

/** Something tall that a bear can stand behind. */
type Screen = { x: number; z: number; half: number; top: number };

const rim = share(new MeshBasicMaterial({ color: INK }));
const glow = share(new MeshBasicMaterial({ color: "#fff8e2", transparent: true, opacity: 0.8 }));

type Circle = { area: Area; x: number; z: number; radius: number };

/** Circles grow as people add to them, but never so much that the others don't fit. */
function sizeOf(cards: number, areas: number) {
  const most = areas > 8 ? 5.5 : areas > ONE_ROW ? 6.4 : areas > 3 ? 8.6 : 10;
  return Math.min(most, 3.3 + Math.sqrt(cards) * 1.35);
}

function layOut(data: ShopData): { circles: Circle[]; width: number; front: number } {
  const counts = new Map<number, number>();
  for (const { areaId } of data.pieces) counts.set(areaId, (counts.get(areaId) ?? 0) + 1);
  const all = data.areas.map((area) => ({ area, radius: sizeOf(counts.get(area.id) ?? 0, data.areas.length) }));
  const twoRows = all.length > ONE_ROW;
  const half = twoRows ? Math.ceil(all.length / 2) : all.length;
  const rows = [all.slice(0, half), all.slice(half)].filter((row) => row.length);
  const length = (row: typeof all) => row.reduce((sum, { radius }) => sum + radius * 2 + GAP, -GAP);
  // The front row stands between the circles of the back row, so its doors don't cover their text.
  const cell = twoRows ? length(rows[0]) / rows[0].length : 0;
  const circles = rows.flatMap((row, n) => {
    let x = -length(row) / 2 + (twoRows ? (n ? cell / 4 : -cell / 4) : 0);
    return row.map(({ area, radius }) => {
      const circle = { area, radius, x: x + radius, z: n ? 20 : twoRows ? -1 : 0 };
      x += radius * 2 + GAP;
      return circle;
    });
  });
  const reach = Math.max(11, ...circles.map(({ x, radius }) => Math.abs(x) + radius));
  return { circles, width: (reach + ENDS) * 2, front: twoRows ? 28 : 13 };
}

/** The idea a circle shows off: a model if anyone made one, or else a drawing of the favorite idea. */
function showpiece(area: Area, pieces: Piece[], family: Family) {
  const models = pieces.filter(({ block, hidden }) => block && !hidden);
  models.sort((a, b) => b.votes[0].length - a.votes[0].length);
  const favorite = family.ideas(area.id).find(({ hidden }) => !hidden);
  return { model: models[0], favorite };
}

/** Everything the floor shows, in one string. While it stays the same, nothing has to be built again. */
export function hubKey(data: ShopData): string {
  const family = makeFamily(data.pieces);
  return JSON.stringify([
    data.shop,
    data.areas.map((area) => {
      const pieces = data.pieces.filter(({ areaId }) => areaId === area.id);
      const { model, favorite } = showpiece(area, pieces, family);
      const card = model ? model.block : favorite && [favorite.id, favorite.title, favorite.body, favorite.picture, favorite.color];
      return [area, pieces.length, family.ideas(area.id).length, questions(pieces), card];
    }),
  ]);
}

export function buildHub(data: ShopData, photos: Photos, calm: boolean, from: number | "dressing" | "bench" | null, fresh: boolean): Level {
  const { shop } = data;
  const family = makeFamily(data.pieces);
  const { circles, width, front } = layOut(data);
  const root = new Group();
  const still = new Group();
  const obstacles: Obstacle[] = [];
  const spots: Spot[] = [];
  const pedestals: Pedestal[] = [];
  const growing: Group[] = [];
  const doorways: Screen[] = [];
  /** What people in each circle shouldn't cover, and what they look at. */
  const views = new Map<number, { circle: Circle; door: Sight; stand: Point | null; text: { from: number; to: number; half: number } }>();
  let alive = true;

  const depth = front - WALL_Z;
  still.add(
    box(width, 1, depth, FLOORS[shop.wall % FLOORS.length], 0, -0.5, (front + WALL_Z) / 2),
    box(width, 8, 0.6, SHOP_WALLS[shop.wall % SHOP_WALLS.length], 0, 4, WALL_Z),
    box(width, 0.6, 0.75, "#ffc548", 0, 8.2, WALL_Z),
    box(width, 1, 0.7, "#14253b", 0, 0.5, WALL_Z),
  );
  if (width > 46)
    for (const x of [-0.31, 0.31].map((part) => part * width))
      still.add(
        box(8, 3, 0.3, "#dff0fb", x, 5.2, WALL_Z + 0.4),
        box(0.2, 3, 0.36, "#fff", x, 5.2, WALL_Z + 0.4),
        box(8, 0.2, 0.36, "#fff", x, 5.2, WALL_Z + 0.4),
      );
  const sign = picture(15, 3, 1024, (pen, w, h) => {
    pen.fillStyle = "#ffc548";
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = "#14253b";
    pen.textAlign = "center";
    pen.fillText(fit(pen, `BEARS 930  ${shop.season ?? ""}`.trim(), w * 0.9, 150, 800), w / 2, h * 0.74);
  });
  sign.position.set(0, 5.4, WALL_Z + 0.4);
  root.add(sign);

  for (const { area, x, z, radius } of circles) {
    const [light, deep] = areaTint(area);
    const pieces = data.pieces.filter(({ areaId }) => areaId === area.id);
    const ideas = family.ideas(area.id).length;
    const open = questions(pieces);

    const rug = new Group();
    const top = new Mesh(new CylinderGeometry(radius, radius, 0.08, 64), mat(light));
    top.receiveShadow = true;
    top.position.y = 0.05;
    const edge = new Mesh(new CylinderGeometry(radius + 0.16, radius + 0.16, 0.06, 64), rim);
    edge.position.y = 0.03;
    rug.add(edge, top);
    rug.position.set(x, 0, z);
    root.add(rug);
    growing.push(rug);

    // A doorway into the room, with its name above it. Long names get a wider board.
    const doorZ = z - radius * 0.62;
    const doorWidth = Math.min(5.4, radius * 1.05);
    const wide = area.name.length > 11;
    const board = { width: wide ? Math.min(radius * 1.9, doorWidth + 3.6) : doorWidth + 1.2, height: wide ? 1.9 : 1.5 };
    for (const side of [-1, 1]) still.add(box(0.5, 5, 0.5, deep, x + (side * doorWidth) / 2, 2.5, doorZ));
    const boardY = 4.75 + board.height / 2;
    doorways.push({ x, z: doorZ, half: board.width / 2, top: 4.75 + board.height });
    still.add(box(board.width, board.height, 0.7, deep, x, boardY, doorZ));
    const name = picture(board.width - 0.3, board.height - 0.2, 512, (pen, w, h) => {
      pen.fillStyle = "#fff";
      pen.textAlign = "center";
      const text = fit(pen, area.name, w * 0.94, h * (wide ? 0.62 : 0.78), 700, h * (wide ? 0.58 : 0.4));
      if (text === area.name) pen.fillText(text, w / 2, h * (wide ? 0.7 : 0.76));
      else {
        pen.font = font(700, h * 0.45);
        lines(pen, area.name, w * 0.94, 2).forEach((line, i) => pen.fillText(line, w / 2, h * (0.42 + i * 0.46)));
      }
    });
    name.position.set(x, boardY, doorZ + 0.42);
    const doorway = new Mesh(new PlaneGeometry(doorWidth - 0.5, 4.7), glow);
    doorway.position.set(x, 2.4, doorZ - 0.1);
    root.add(name, doorway);

    const { model, favorite } = showpiece(area, pieces, family);
    const stand = model?.block ? pedestal(model.block, x, z + 0.6, 0.6, calm) : null;
    if (stand) {
      root.add(stand.group);
      pedestals.push(stand);
      obstacles.push({ x, z: z + 0.6, radius: 2.1 });
    } else if (favorite) {
      root.add(easel(favorite, x, z + 0.2, areaTint(area), photos, () => alive));
      obstacles.push({ x, z: z + 0.2, radius: 1.7 });
    }

    // Painted a bit long, like the words on a road, because everyone sees them from the side.
    const room = stand || favorite ? { from: 2.6, to: radius - 0.5 } : { from: -radius * 0.2, to: radius * 0.75 };
    const text = { width: textWidth(radius), depth: Math.min(3.2, room.to - room.from) };
    const count = picture(text.width, text.depth, 512, (pen, w, h) => {
      const unit = w / text.width;
      const write = (words: string, size: number, weight: number, y: number, space: number) => {
        // The size is across the floor; the letters are as much longer as fits.
        const tallest = (h * space) / (size * unit);
        pen.save();
        pen.translate(w / 2, h * y);
        pen.scale(1, Math.min(1.5, tallest));
        pen.fillText(fit(pen, words, w * 0.98, size * unit, weight), 0, 0);
        pen.restore();
      };
      pen.fillStyle = deep;
      pen.textAlign = "center";
      if (!ideas) write("No ideas yet", 1.05, 700, 0.6, 0.6);
      else if (!open) write(many(ideas, "idea"), 1.35, 700, 0.6, 0.6);
      else {
        write(many(ideas, "idea"), 1.25, 700, 0.42, 0.52);
        write(many(open, "question"), 1.05, 600, 0.92, 0.5);
      }
    });
    count.rotation.x = -Math.PI / 2;
    count.position.set(x, 0.12, z + (room.from + room.to) / 2);
    root.add(count);
    views.set(area.id, {
      circle: { area, x, z, radius },
      door: { x, z: doorZ, half: doorWidth / 2, from: 1 },
      stand: stand ? { x, z: z + 0.6 } : favorite ? { x, z: z + 0.2 } : null,
      text: { from: z + room.from, to: z + room.to, half: Math.min(3.4, text.width / 2) },
    });

    const box3 = target(radius * 2, ideas ? 4.5 : 3, radius * 1.7, x, 2.2, z);
    root.add(box3);
    spots.push({
      target: box3,
      tip: ideas ? `Go into ${area.name}` : `Start the ${area.name} room`,
      go: { to: "area", id: area.id },
      at: { x, z: doorZ + 1.2 },
      door: { x, z },
    });
  }

  const boothX = width / 2 - 3.8;
  const booths: Booth[] = [dressing(-boothX, -8.6, BOOTH_TURN), bench(boothX, -8.6, -BOOTH_TURN)];
  for (const booth of booths) {
    still.add(booth.still);
    root.add(booth.pictures);
    obstacles.push(...booth.obstacles);
    spots.push(booth.spot);
    root.add(booth.spot.target);
  }
  root.add(fuse(still));

  const home = circles.find(({ area }) => area.id === from);
  const booth = from === "dressing" ? booths[0] : from === "bench" ? booths[1] : null;
  const first = circles[0];
  // In front of the door you came out of, or else between the first two circles.
  const near = home
    ? { x: home.x, z: home.z + home.radius + 1, spots: 7 }
    : booth
      ? { ...booth.spot.door, spots: 7 }
      : { x: !first ? 0 : circles.length > 1 ? first.x + first.radius + GAP / 2 : -first.radius - 1.6, z: 5.6, spots: 11 };
  const lookZ = circles.length > ONE_ROW ? 7 : 0.5;
  const pitch = circles.length > ONE_ROW ? 0.62 : 0.5;
  const eye = (lookX: number, far: number) => ({
    x: lookX + Math.sin(YAW) * Math.cos(pitch) * far,
    y: LOOK_Y + Math.sin(pitch) * far,
    z: lookZ + Math.cos(YAW) * Math.cos(pitch) * far,
  });
  /** Whether a doorway is between your bear and the camera, on any screen. The camera goes along with your bear all the way, or not at all, or in between. */
  const hidden = (x: number, z: number) =>
    FARS.flatMap((far) => [eye(0, far), eye(x, far)]).some((from) =>
      doorways.some((one) => {
        const part = (one.z - z) / (from.z - z);
        return part > 0 && from.y * part < one.top && Math.abs(x + (from.x - x) * part - one.x) < one.half + HALF_BEAR;
      }),
    );
  const bounds = { x: width / 2 - 1, back: -WALL_Z - 1, front: front - 1 };
  const slope = Math.tan(pitch);
  /** Whether a bear fits here at all. */
  const fits = (x: number, z: number) =>
    Math.abs(x) < bounds.x && z > -bounds.back && z < bounds.front && !hidden(x, z) &&
    obstacles.every((one) => Math.hypot(x - one.x, z - one.z) > one.radius + 0.1);
  const inCircle = (id: number): Gathering | null => {
    const view = views.get(id);
    if (!view) return null;
    const { circle, door, stand, text } = view;
    const middle = stand ?? { x: circle.x, z: circle.z - circle.radius * 0.3 };
    const best = Math.min(circle.radius - 0.9, 3.7);
    const worth = (x: number, z: number): Worth | null => {
      const out = Math.hypot(x - circle.x, z - circle.z) - circle.radius;
      const elsewhere = circles.some((one) => one.area.id !== id && Math.hypot(x - one.x, z - one.z) < one.radius + 0.6);
      // Behind the doorway nobody would see them.
      const behind = Math.abs(x - door.x) < door.half + 1.5 && z < door.z + 0.8;
      if (out > RIM || elsewhere || behind || !fits(x, z)) return null;
      const inTheWay =
        covers(x, z, door, slope, YAW) ||
        (z > text.from && z < text.to + HIDES && Math.abs(x - circle.x) < text.half + 1) ||
        (stand !== null && (covers(x, z, { ...stand, half: 1.8, from: 0.8 }, slope, YAW) || (z < stand.z && Math.abs(x - stand.x) < 2.6)));
      return {
        cost: Math.abs(Math.hypot(x - middle.x, z - middle.z) - best) + Math.abs(z - middle.z - 0.4) * 0.35 + Math.max(0, out) * 2,
        tier: inTheWay || out > 3 ? 2 : out > -0.7 ? 1 : 0,
      };
    };
    return { places: gather(circle, circle.radius + RIM, worth), face: middle, up: 0, lowTags: false };
  };
  const atBooth = ({ spot }: Booth, turn: number): Gathering => {
    const { x: bx, z: bz } = spot.target.position;
    const worth = (x: number, z: number): Worth | null => {
      if (!fits(x, z) || circles.some((one) => Math.hypot(x - one.x, z - one.z) < one.radius + 0.6)) return null;
      const side = (x - bx) * Math.cos(turn) - (z - bz) * Math.sin(turn);
      const ahead = (x - bx) * Math.sin(turn) + (z - bz) * Math.cos(turn);
      if (ahead < 2.4) return null;
      const far = Math.hypot(side, ahead);
      return { cost: Math.abs(far - 4), tier: Math.abs(side) < 1.9 || far > 9 ? 2 : far > 6 ? 1 : 0 };
    };
    return { places: gather({ x: bx, z: bz }, 18, worth), face: { x: bx, z: bz }, up: 0, lowTags: false };
  };
  const gatherings = new Map<string, Gathering | null>();
  const gathering = (key: string) => {
    let found = gatherings.get(key);
    if (found === undefined) {
      found = key === "dressing" ? atBooth(booths[0], BOOTH_TURN)
        : key === "bench" ? atBooth(booths[1], -BOOTH_TURN)
        : inCircle(Number(key.replace("area:", "")));
      gatherings.set(key, found);
    }
    return found;
  };

  const start = {
    ...near,
    free: (x: number, z: number) =>
      // Not behind the doorways, unless you come out of a side room there.
      z > Math.min(0, near.z - 1) &&
      // Farther to the front, a phone has its bar.
      z < lookZ + PHONE_FRONT &&
      // Nor out by the walls, where a phone shows nothing but floor.
      (home || booth || circles.length < 2 || (x > circles[0].x && x < circles[circles.length - 1].x)) &&
      (circles.length !== 1 || Math.abs(x) < circles[0].radius + 4) &&
      circles.every(
        (one) =>
          Math.hypot(x - one.x, z - one.z) > one.radius + 0.9 &&
          // Right in front of a circle, a bear and its name hide the text.
          (Math.abs(x - one.x) > textWidth(one.radius) / 2 + HALF_BEAR || z < one.z || z > one.z + one.radius + HIDES),
      ) &&
      booths.every(({ spot }) => Math.hypot(x - spot.door.x, z - spot.door.z) > 2) &&
      !hidden(x, z),
  };

  const edgeX = width / 2;
  const bornAt = performance.now();
  return {
    root,
    bounds,
    obstacles,
    spots,
    view: {
      follow: 0.03,
      y: LOOK_Y,
      z: lookZ,
      far: 45,
      slimFar: 46,
      yaw: YAW,
      pitch,
      keep: {
        points: [
          new Vector3(-edgeX, 8.4, WALL_Z), new Vector3(edgeX, 8.4, WALL_Z),
          new Vector3(-edgeX + 0.6, 0, -6), new Vector3(edgeX - 0.6, 0, -6),
          ...circles.flatMap(({ x, z, radius }) =>
            [[-1, 0], [1, 0], [0, 1], [-0.7, 0.7], [0.7, 0.7]].map(([a, b]) => new Vector3(x + a * radius, 0, z + b * radius)),
          ),
        ],
        nearest: 36,
        farthest: 84,
      },
    },
    start,
    gathering,
    shade: Math.min(50, Math.max(30, width / 2 + 2)),
    tick(time) {
      for (const one of pedestals) one.tick(time);
      if (!growing.length || calm || !fresh) return false;
      const part = (performance.now() - bornAt) / 600;
      const size = 0.6 + 0.4 * ease(part);
      for (const rug of growing) rug.scale.set(size, 1, size);
      if (part >= 1) growing.length = 0;
      return true;
    },
    dispose() {
      alive = false;
      disposeTree(root);
    },
  };
}

function easel(piece: Piece, x: number, z: number, tint: readonly [string, string], photos: Photos, alive: () => boolean): Group {
  const group = new Group();
  const wood = new Group();
  wood.add(
    box(2.7, 1.85, 0.14, "#c98b4b", 0, 1.75, 0),
    box(0.14, 2.3, 0.14, "#8a5a33", -0.9, 1.05, -0.2),
    box(0.14, 2.3, 0.14, "#8a5a33", 0.9, 1.05, -0.2),
  );
  const front = picture(2.45, 1.6, 420);
  const draw = () =>
    front.redraw((pen, w, h) =>
      drawCard(pen, w, h, piece, tint, photos, () => {
        if (alive()) draw();
      }),
    );
  draw();
  front.position.set(0, 1.75, 0.1);
  group.add(fuse(wood), front);
  group.position.set(x, 0.08, z);
  group.rotation.x = -0.12;
  return group;
}
