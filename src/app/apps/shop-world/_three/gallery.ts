// A subsystem's room: every idea is one stack on the wall, with its model on a stand in front of it.
import { Group, Vector3 } from "three";
import { family as makeFamily, type Family } from "../_lib/ideas";
import { areaTint, type Area, type Person, type Piece, type ShopData } from "../_lib/types";
import { FILTERS } from "../_lib/filters";
import { fuse } from "./fuse";
import { covers, gather, type Gathering, type Worth } from "./gather";
import { disposeTree, font, INK } from "./kit";
import { ease, pedestal, shell, target, type Level, type Pedestal, type Spot } from "./level";
import { PAPER, picture, type Photos } from "./pictures";
import { makeStack, type Stack } from "./stack";
import type { FilterId } from "./view";

const GAP = 9.4;
const DEPTH = 17;
/** Bears walk no closer to the camera than this, so their feet stay above the page's bar. */
const FRONT = DEPTH / 2 - 3.1;
/** The camera looks higher at two rows. */
const FRONT_TWO_ROWS = 3.4;
/** A phone shows a stack when your bear is at most this far to the side of it. */
const PHONE_SIGHT = 2.2;
/** People come in here: in front of the models, and close to one of the stacks. */
const comeIn = (stacks: number[]) => (x: number, z: number) =>
  z > 1.2 && stacks.some((stack) => Math.abs(x - stack) <= PHONE_SIGHT);
const STACK_Z = -8.1;
/** With more ideas than this, a second row hangs above the first. */
const ONE_ROW = 7;
/** With more ideas than this, their pictures are drawn a little smaller. */
const MANY = 9;
/** Stacks this close to where the camera looks get their pictures. */
const IN_SIGHT = 34;
/** Stacks farther away than this lose them again. */
const OUT_OF_SIGHT = 60;
const GLIDE_SECONDS = 0.45;
const STAND_Z = -1.7;
/** Closer to the wall than this, heads cover the text under the pictures. */
const LOOK_FROM = -1.2;
/** People stand in half circles around this point under the pictures. The first one is this wide. */
const LOOK_AT = -5;
const LOOK_RADIUS = 5.5;
/** Seen from the camera, sight lines fall this much per step. */
const SLOPE = 0.25;

export type Gallery = Level & {
  /** Changes what is on the wall and leaves the rest alone. */
  update(data: ShopData, filter: FilterId): void;
};

type Hung = {
  stack: Stack;
  stand: (Pedestal & { block: string }) | null;
  spot: Spot;
  /** Where it goes, where it came from, and how big it starts, for a short glide. */
  to: { x: number; y: number };
  from: { x: number; y: number; size: number };
  glide: number;
};

export type GalleryOptions = {
  area: Area;
  data: ShopData;
  filter: FilterId;
  photos: Photos;
  calm: boolean;
  /** The idea you come back from, to start in front of it. */
  from: number | null;
};

export function buildGallery({ area, data, filter, photos, calm, from }: GalleryOptions): Gallery {
  const root = new Group();
  const hung = new Map<number, Hung>();
  const leaving: { group: Group; part: number; done(): void }[] = [];
  let order: number[] = [];
  let shownFilter: FilterId | null = null;
  let shownShell = "";
  let room: Group | null = null;
  /** Worked out when someone looks, until the wall changes. */
  const gatherings = new Map<number, Gathering>();

  const frame = picture(4.7, 3.1, 512, (pen, w, h) => {
    pen.fillStyle = PAPER;
    pen.fillRect(0, 0, w, h);
    pen.setLineDash([22, 16]);
    pen.lineWidth = 7;
    pen.strokeStyle = "#50534d";
    pen.strokeRect(8, 8, w - 16, h - 16);
    pen.fillStyle = INK;
    pen.textAlign = "center";
    pen.font = font(600, 54);
    pen.fillText("Hang yours here", w / 2, h * 0.55);
  });
  const frameSpot: Spot = {
    target: target(4.8, 3.2, 0.8, 0, 0, STACK_Z),
    tip: "Add an idea",
    go: { to: "new-idea" },
    at: { x: 0, z: STACK_Z + 3 },
    door: { x: 0, z: STACK_Z },
  };
  root.add(frame, frameSpot.target);

  const level: Gallery = {
    root,
    bounds: { x: 10, back: DEPTH / 2 - 0.8, front: FRONT },
    obstacles: [],
    spots: [],
    view: { follow: 0.3, y: 4.7, z: -3, far: 32, slimFar: 33, yaw: 0.05, pitch: 0.2 },
    start: { x: 0, z: 4.6, spots: 0, free: () => true },
    shade: 30,
    update,
    tick,
    gathering,
    dispose() {
      for (const { stack } of hung.values()) stack.dispose();
      disposeTree(root);
    },
  };
  arrange(data, filter);
  fillNear(level.start.x * level.view.follow, 4);
  return level;

  function update(next: ShopData, nextFilter: FilterId) {
    area = next.areas.find(({ id }) => id === area.id) ?? area;
    arrange(next, nextFilter);
  }

  function arrange(next: ShopData, nextFilter: FilterId) {
    const first = shownFilter === null;
    const family = makeFamily(next.pieces);
    const people = new Map(next.people.map((person) => [person.id, person]));
    const fits = FILTERS.find(({ id }) => id === nextFilter) ?? FILTERS[0];
    const ideas = family.ideas(area.id).filter((idea) => fits.fits(idea, family));
    const byId = new Map(ideas.map((idea) => [idea.id, idea]));
    if (nextFilter === shownFilter) {
      // Stay put while people look: a vote doesn't make the pictures trade places.
      const known = order.filter((id) => byId.has(id));
      order = [...known, ...ideas.map(({ id }) => id).filter((id) => !known.includes(id))];
    } else order = ideas.map(({ id }) => id);
    shownFilter = nextFilter;

    const rows = order.length > ONE_ROW ? 2 : 1;
    const columns = Math.ceil((order.length + 1) / rows);
    const width = Math.max(22, columns * GAP + 3);
    buildShell(width, rows);
    const left = (-(columns - 1) * GAP) / 2;
    const place = (n: number) => ({ x: left + (n % columns) * GAP, y: rows > 1 && n < columns ? 15.2 : 6.5 });

    for (const [id, one] of hung) if (!byId.has(id)) takeDown(id, one);
    order.forEach((id, n) => {
      const idea = byId.get(id);
      if (idea) hang(idea, place(n), family, people, first);
    });

    const free = place(order.length);
    frame.position.set(free.x, free.y, STACK_Z + 0.1);
    frameSpot.target.position.set(free.x, free.y, STACK_Z);
    frameSpot.target.updateMatrixWorld();
    frameSpot.at.x = frameSpot.door.x = free.x;

    level.bounds.x = width / 2 - 1;
    level.bounds.front = rows > 1 ? FRONT_TWO_ROWS : FRONT;
    level.spots = [...hung.values()].map(({ spot }) => spot).concat(frameSpot);
    level.obstacles = [...hung.values()].flatMap(({ stand, to }) => (stand ? [{ x: to.x, z: STAND_Z, radius: 2.1 }] : []));
    const far = rows > 1 ? 48 : Math.min(40, Math.max(32, width));
    // The outer stacks have to be on screen, with a little wall next to them.
    const outer = -left + 4;
    const corners = [-outer, outer].flatMap((x) => [
      new Vector3(x, rows > 1 ? 19.4 : 10.6, -DEPTH / 2),
      new Vector3(x, 0, -DEPTH / 2),
    ]);
    level.view = {
      ...level.view,
      follow: columns > 3 ? 0.9 : 0.3,
      y: rows > 1 ? 8.6 : 4.7,
      far,
      slimFar: rows > 1 ? 46 : 33,
      keep: { points: [...corners, new Vector3(0, 0, level.bounds.front)], nearest: far, farthest: far * 1.25 },
    };
    gatherings.clear();
    const cameFrom = from === null ? undefined : hung.get(from);
    const stacks = order.length ? order.slice(0, columns).map((_, n) => place(n).x) : [free.x];
    level.start = cameFrom
      ? { x: cameFrom.to.x + 1.5, z: 3.2, spots: 5, free: comeIn([cameFrom.to.x]) }
      : { x: stacks[Math.min(1, stacks.length - 1)], z: 4.6, spots: 11, free: comeIn(stacks) };
  }

  function gathering(key: string): Gathering | null {
    const id = Number(key.replace("idea:", ""));
    const one = hung.get(id);
    if (!one) return null;
    let found = gatherings.get(id);
    if (!found) {
      const { to } = one;
      const stands = level.obstacles.map(({ x, z }) => ({ x, z, half: 1.6, from: 1.2 }));
      const worth = (x: number, z: number): Worth | null => {
        if (Math.abs(x) > level.bounds.x || z < LOOK_FROM || z > level.bounds.front) return null;
        if (level.obstacles.some((stand) => Math.hypot(x - stand.x, z - stand.z) < stand.radius + 0.1)) return null;
        const aside = Math.abs(x - to.x);
        return {
          cost: Math.abs(Math.hypot(aside, z - LOOK_AT) - LOOK_RADIUS) + aside * 0.15 + Math.max(0, aside - GAP * 0.7) * 3,
          tier: aside > GAP * 0.7 || stands.some((stand) => covers(x, z, stand, SLOPE, level.view.yaw)) ? 2 : aside > GAP / 2 ? 1 : 0,
        };
      };
      found = { places: gather({ x: to.x, z: 1.8 }, GAP * 2, worth), face: { x: to.x, z: STACK_Z }, up: to.y > 9 ? 0.6 : 0.35, lowTags: true };
      gatherings.set(id, found);
    }
    return found;
  }

  function buildShell(width: number, rows: number) {
    const [floor] = areaTint(area);
    const key = `${width} ${rows} ${floor}`;
    if (key === shownShell) return;
    shownShell = key;
    const next = new Group();
    next.add(...shell(width, DEPTH, rows > 1 ? 19.4 : 10.6, floor));
    if (room) disposeTree(room);
    room = fuse(next);
    root.add(room);
  }

  function hang(idea: Piece, to: { x: number; y: number }, family: Family, people: Map<number, Person>, first: boolean) {
    let one = hung.get(idea.id);
    if (one) {
      one.stack.update(idea, family, people);
      if (one.to.x !== to.x || one.to.y !== to.y) {
        const { x, y } = one.stack.group.position;
        one.from = { x, y, size: 1 };
        one.glide = calm ? 1 : 0;
      }
      one.to = to;
    } else {
      const stack = makeStack(idea, family, people, { tint: areaTint(area), photos, small: order.length > MANY });
      if (!first) stack.fill();
      root.add(stack.group);
      const spot: Spot = {
        target: target(7, 8.6, 1.2, 0, 0, STACK_Z + 0.4),
        tip: "",
        go: { to: "idea", id: idea.id },
        at: { x: 0, z: STACK_Z + 3.4 },
        door: { x: 0, z: STACK_Z + 0.4 },
      };
      root.add(spot.target);
      one = { stack, stand: null, spot, to, from: { ...to, size: 0 }, glide: first || calm ? 1 : 0 };
      hung.set(idea.id, one);
    }

    const { spot } = one;
    spot.tip = `Open ${idea.title}`;
    spot.at.x = to.x;
    // Two ideas hang above each other: the upper one is a bit to the right for the Enter key.
    spot.door.x = to.x + (to.y > 9 ? 1.5 : level.view.y > 5 ? -1.5 : 0);
    spot.target.position.set(to.x, to.y - 0.7, STACK_Z + 0.4);
    spot.target.updateMatrixWorld();

    // Only the lower row has room for a model in front of it.
    const models = family.pile(idea).filter(({ block, hidden }) => block && !hidden);
    const block = to.y > 9 ? null : (models.sort((a, b) => b.votes[0].length - a.votes[0].length)[0]?.block ?? null);
    if (one.stand && one.stand.block !== block) {
      disposeTree(one.stand.group);
      one.stand = null;
    }
    if (block && !one.stand) {
      const stand = pedestal(block, to.x, STAND_Z, 0.58, calm);
      if (stand) {
        root.add(stand.group);
        one.stand = { ...stand, block };
      }
    }
    pose(one);
  }

  function pose(one: Hung) {
    const part = ease(one.glide);
    const x = one.from.x + (one.to.x - one.from.x) * part;
    const y = one.from.y + (one.to.y - one.from.y) * part;
    one.stack.group.position.set(x, y, STACK_Z);
    one.stack.group.scale.setScalar(Math.max(0.001, one.from.size + (1 - one.from.size) * part));
    if (one.stand) one.stand.group.position.x = x;
  }

  function takeDown(id: number, one: Hung) {
    hung.delete(id);
    disposeTree(one.spot.target);
    if (one.stand) disposeTree(one.stand.group);
    if (calm) one.stack.dispose();
    else leaving.push({ group: one.stack.group, part: 0, done: one.stack.dispose });
  }

  /** Returns whether it drew any. */
  function fillNear(lookX: number, most: number): boolean {
    const away = ({ to }: Hung) => Math.abs(to.x - lookX);
    for (const one of hung.values()) if (away(one) > OUT_OF_SIGHT) one.stack.empty();
    const empty = [...hung.values()].filter((one) => !one.stack.filled && away(one) < IN_SIGHT);
    empty.sort((a, b) => away(a) - away(b));
    for (const one of empty.slice(0, most)) one.stack.fill();
    return empty.length > 0;
  }

  function tick(time: number, seconds: number, lookX: number): boolean {
    let moving = leaving.length > 0;
    for (const one of hung.values()) {
      if (one.stand && Math.abs(one.to.x - lookX) < IN_SIGHT) one.stand.tick(time);
      if (one.glide >= 1) continue;
      moving = true;
      one.glide = Math.min(1, one.glide + seconds / GLIDE_SECONDS);
      pose(one);
    }
    for (const one of [...leaving]) {
      one.part += seconds / 0.25;
      one.group.scale.setScalar(Math.max(0.001, 1 - ease(one.part)));
      if (one.part < 1) continue;
      leaving.splice(leaving.indexOf(one), 1);
      one.done();
    }
    return fillNear(lookX, 1) || moving;
  }
}
