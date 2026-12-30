// Everyone else's bears: those who walk around here, and those who look at something that can be seen from here. The server only says where a walk starts and ends; the steps in between are worked out here.
import type { Camera, Group } from "three";
import { shortName } from "../_lib/words";
import { WALK_SPEED, type LiveBear, type Person, type PersonId, type Place, type ShopData } from "../_lib/types";
import { makeBear, type Bear } from "./bears";
import { gazes, type Gathering } from "./gather";
import type { Level } from "./level";
import { Shades } from "./shades";
import type { Box, Tag, Tags } from "./tags";
import { standable, step, type Point } from "./walk";

/** Bears are this far apart when they would stand on the same spot. */
const ELBOW_ROOM = 2;
/** Behind each other they need this many times more, or the one in front hides the other. Less in a crowd, to fit. */
const BEHIND = { few: 3, crowd: 1.4 };
const POP_SECONDS = 0.35;
/** With more bears than this around, only the nearest ones show their name. */
const TAGS_SHOWN = 12;
/** With more bears than this around, they lose their finest lines. */
const CROWDED = 14;
/** New bears made in one frame, so 50 people coming in at once don't make it stutter. */
const NEW_PER_FRAME = 2;
const GOLDEN_ANGLE = 2.4;
/** Bears at least this tall on the screen, in pixels, are made finely and get a real shadow, but only the tallest few. */
const FINE_PIXELS = 78;
const FINE_BEARS = 10;
/** A fine bear stays fine until it is this much smaller, so it doesn't go back and forth. */
const STAYS_FINE = 1.2;
/** People who look at different things can end up next to each other. They are at least this far apart. */
const SHOULDERS = 1.1;
const TURN_SPEED = 7;
/** How high a name on someone's back is. */
const LOW_TAG = 0.35;

/** Someone who looks at something from here, and which of its places is theirs. */
type Watch = { key: string; n: number; spot: Point; from: Gathering };

type Mate = {
  person: PersonId;
  bear: Bear;
  tag: Tag;
  /** The message this walk came from. */
  news: LiveBear;
  /** Where the bear is by the rules, and where it goes. */
  at: Point;
  to: Point | null;
  stuckFor: number;
  watch: Watch | null;
  /** It walks after its own person, who is somewhere else already. */
  late: boolean;
  /** How far it is drawn from there: to make room for others, and to smooth out a correction. */
  shift: Point;
  shiftTo: Point;
  size: number;
  leaving: boolean;
  phase: number;
};

const sameWalk = (a: LiveBear, b: LiveBear) => a.x === b.x && a.z === b.z && a.toX === b.toX && a.toZ === b.toZ;

export class Crowd {
  private mates = new Map<PersonId, Mate>();
  private bears: LiveBear[] = [];
  private people: Map<PersonId, Person> = new Map();
  private place: Place | null = null;
  private level: Level | null = null;
  private parent: Group | null = null;
  /** Bears that were here before you came in stand still at the end of their walk. */
  private arriving = true;
  private unsettled = true;
  private plain = false;
  private me: Point | null = null;
  private gaze: ((place: Place) => string | null) | null = null;
  private watches = new Map<PersonId, Watch>();
  /** The shadows of the bears that have no real one. */
  private shades = new Shades();
  readonly shadows = this.shades.mesh;

  constructor(private meId: PersonId, private tags: Tags) {}

  set(bears: LiveBear[], people: Map<PersonId, Person>) {
    this.bears = bears;
    this.people = people;
    this.sync();
  }

  /** You came into a place. Its level has been built. */
  enter(place: Place, level: Level, parent: Group, data: ShopData) {
    this.leave();
    this.place = place;
    this.level = level;
    this.parent = parent;
    this.arriving = true;
    this.refresh(data);
  }

  /** Something about the shop changed, so ideas may hang somewhere else or be gone. */
  refresh(data: ShopData) {
    const { place, level } = this;
    this.gaze = place && level?.gathering ? gazes(data, place) : null;
    this.sync();
  }

  /** Where everyone stands or goes. */
  standing(): Point[] {
    return this.here().map(({ person, toX, toZ }) => this.watches.get(person)?.spot ?? { x: toX, z: toZ });
  }

  /** The place was built again around everyone. */
  rebuilt(level: Level, parent: Group, data: ShopData) {
    this.level = level;
    this.parent = parent;
    for (const { bear } of this.mates.values()) parent.add(bear.group);
    this.unsettled = true;
    this.refresh(data);
  }

  leave() {
    for (const mate of this.mates.values()) this.remove(mate);
    this.place = this.level = this.parent = this.gaze = this.me = null;
    this.watches.clear();
    this.shades.clear();
  }

  private remove(mate: Mate) {
    mate.bear.dispose();
    mate.tag.remove();
    this.mates.delete(mate.person);
  }

  private here(): LiveBear[] {
    return this.bears.filter(
      ({ person, place }) => (place === this.place || this.watches.has(person)) && person !== this.meId && this.people.has(person),
    );
  }

  /** Gives everyone who looks at something here a place. Who has one keeps it, unless the thing itself moved. */
  private seat() {
    const { level, gaze, me } = this;
    const before = this.watches;
    this.watches = new Map();
    if (!level?.gathering || !gaze) return;
    const looking = new Map<PersonId, string>();
    for (const { person, place } of this.bears) {
      const key = place === this.place || person === this.meId ? null : gaze(place);
      if (key) looking.set(person, key);
    }
    const taken: Point[] = [];
    const free = (spot: Point, others: Point[]) => others.every((one) => Math.hypot(spot.x - one.x, spot.z - one.z) >= SHOULDERS);
    const sit = (person: PersonId, key: string, from: Gathering, n: number) => {
      const spot = from.places[n];
      taken.push(spot);
      this.watches.set(person, { key, n, spot, from });
      looking.delete(person);
    };
    for (const [person, { key, n }] of before) {
      const from = looking.get(person) === key ? level.gathering(key) : null;
      if (from && n < from.places.length && free(from.places[n], taken)) sit(person, key, from, n);
    }
    for (const [person, key] of [...looking].sort(([a], [b]) => a - b)) {
      const from = level.gathering(key);
      const n = from?.places.findIndex((spot) => free(spot, me ? [...taken, me] : taken)) ?? -1;
      if (from && n >= 0) sit(person, key, from, n);
    }
  }

  private sync() {
    const { level } = this;
    if (!level) return;
    this.seat();
    const here = new Map(this.here().map((bear) => [bear.person, bear]));
    for (const mate of this.mates.values()) {
      const news = here.get(mate.person);
      if (mate.leaving !== !news) this.unsettled = true;
      mate.leaving = !news;
      const person = this.people.get(mate.person);
      if (person) {
        mate.bear.dress(person.look);
        mate.tag.setText(shortName(this.people, person.id));
      }
      if (!news || level.pose) continue;
      const watch = this.watches.get(mate.person) ?? null;
      const was = mate.watch;
      mate.watch = watch;
      if (watch) {
        if (was?.spot.x !== watch.spot.x || was.spot.z !== watch.spot.z) this.walkOn(mate, watch.spot);
      } else if (was || (mate.late && !sameWalk(news, mate.news))) {
        this.walkOn(mate, standable(level, { x: news.toX, z: news.toZ }));
        mate.late = true;
      } else if (!sameWalk(news, mate.news)) this.follow(mate, news, level);
      mate.news = news;
    }
  }

  /** Walks from where it is drawn now, wherever its person is. */
  private walkOn(mate: Mate, to: Point) {
    mate.at = { x: mate.at.x + mate.shift.x, z: mate.at.z + mate.shift.z };
    mate.to = to;
    mate.shift = { x: 0, z: 0 };
    mate.shiftTo = { x: 0, z: 0 };
    mate.stuckFor = 0;
    mate.late = false;
    this.unsettled = true;
  }

  private follow(mate: Mate, news: LiveBear, level: Level) {
    // Draw it where it was, and let the difference with the news fade away while it walks on.
    const from = standable(level, news);
    mate.shift.x += mate.at.x - from.x;
    mate.shift.z += mate.at.z - from.z;
    if (Math.hypot(mate.shift.x, mate.shift.z) > 12) mate.shift.x = mate.shift.z = 0;
    mate.at = from;
    mate.to = standable(level, { x: news.toX, z: news.toZ });
    mate.stuckFor = 0;
    mate.shiftTo = { x: 0, z: 0 };
    this.unsettled = true;
  }

  private addNew(calm: boolean) {
    const { level, parent } = this;
    if (!level || !parent) return;
    let made = 0;
    const waiting = this.here().filter(({ person }) => !this.mates.has(person));
    for (const news of waiting) {
      if (level.pose && this.mates.size >= level.pose.guests.length) break;
      if (made++ >= NEW_PER_FRAME) return;
      const person = this.people.get(news.person);
      if (!person) continue;
      const bear = makeBear(person.look, level.pose ? "far" : "tiny");
      const watch = this.watches.get(news.person) ?? null;
      const end = watch?.spot ?? standable(level, { x: news.toX, z: news.toZ });
      const settled = this.arriving || watch !== null || Boolean(level.pose);
      const mate: Mate = {
        person: news.person,
        bear,
        tag: this.tags.make("mate", shortName(this.people, news.person)),
        news,
        at: settled ? end : standable(level, news),
        to: settled ? null : end,
        stuckFor: 0,
        watch,
        late: false,
        shift: { x: 0, z: 0 },
        shiftTo: { x: 0, z: 0 },
        size: calm || this.arriving ? 1 : 0,
        leaving: false,
        phase: (news.person * 1.7) % 6,
      };
      bear.group.rotation.y = 0.3 - ((news.person * 0.37) % 0.8);
      if (watch) bear.group.rotation.y = towards(end, watch.from.face);
      const guest = level.pose?.guests[this.mates.size];
      if (guest) {
        mate.at = { x: guest.x, z: guest.z };
        bear.group.rotation.y = guest.turn;
      }
      bear.setPlain(this.plain);
      parent.add(bear.group);
      this.mates.set(news.person, mate);
      this.unsettled = true;
    }
    this.arriving = false;
  }

  /** Gives everyone who stands still their own spot. The same bears always end up the same way. */
  private settle(me: Point | null) {
    const { level } = this;
    this.unsettled = false;
    if (!level || level.pose) return;
    const taken: Point[] = me ? [me] : [];
    const resting = [...this.mates.values()].filter(({ to, leaving }) => !to && !leaving);
    for (const { watch } of this.mates.values()) if (watch) taken.push(watch.spot);
    for (const { watch, at, shiftTo } of resting) {
      if (!watch) continue;
      // Steps aside a little when you stand on its place.
      const away = me ? Math.hypot(watch.spot.x - me.x, watch.spot.z - me.z) : ELBOW_ROOM;
      const aside = Math.max(0, SHOULDERS * 1.4 - away) * (me && watch.spot.x < me.x ? -1 : 1);
      shiftTo.x = watch.spot.x + aside - at.x;
      shiftTo.z = watch.spot.z - at.z;
    }
    const standing = resting.filter(({ watch }) => !watch);
    standing.sort((a, b) => a.person - b.person);
    const behind = standing.length > CROWDED ? BEHIND.crowd : BEHIND.few;
    const tooClose = (a: Point, b: Point) => Math.hypot(a.x - b.x, (a.z - b.z) / behind) < ELBOW_ROOM;
    for (const mate of standing) {
      let spot = mate.at;
      for (let i = 1; i < 90 && taken.some((one) => tooClose(one, spot)); i++) {
        const away = 0.62 * ELBOW_ROOM * Math.sqrt(i + 1);
        const angle = mate.phase + i * GOLDEN_ANGLE;
        spot = standable(level, { x: mate.at.x + Math.cos(angle) * away, z: mate.at.z + Math.sin(angle) * away * behind });
      }
      taken.push(spot);
      mate.shiftTo = { x: spot.x - mate.at.x, z: spot.z - mate.at.z };
    }
  }

  /** Makes the bears that are big on the screen finely, one per frame. Returns whether it changed one. */
  private refine(tall: (x: number, z: number) => number): boolean {
    if (this.level?.pose) return false;
    const seen = [...this.mates.values()].map((mate) => {
      const { x, z } = mate.bear.group.position;
      return { bear: mate.bear, pixels: tall(x, z) * (mate.bear.detail === "far" ? STAYS_FINE : 1) };
    });
    seen.sort((a, b) => b.pixels - a.pixels);
    const wrong = seen.find(({ bear, pixels }, i) => (i < FINE_BEARS && pixels > FINE_PIXELS) !== (bear.detail === "far"));
    wrong?.bear.setDetail(wrong.bear.detail === "far" ? "tiny" : "far");
    return wrong !== undefined;
  }

  /**
   * `me` is where you stand, or null while you walk. `tall` says how many pixels tall a bear is somewhere.
   * Returns whether anything moved, apart from nodding heads.
   */
  tick(time: number, seconds: number, calm: boolean, me: Point | null, tall: (x: number, z: number) => number): boolean {
    const { level } = this;
    if (!level) return false;
    const before = this.mates.size;
    this.addNew(calm);
    // You stopped somewhere: whoever stood there steps aside.
    if (me && !this.me) this.unsettled = true;
    this.me = me;
    let moving = this.unsettled || this.mates.size !== before || this.refine(tall);
    const plain = this.mates.size > CROWDED;
    if (plain !== this.plain) {
      this.plain = plain;
      for (const { bear } of this.mates.values()) bear.setPlain(plain);
    }
    if (this.unsettled) this.settle(me);

    this.shades.clear();
    for (const mate of [...this.mates.values()]) {
      const { bear } = mate;
      const { size } = mate;
      mate.size = calm
        ? mate.leaving ? 0 : 1
        : Math.max(0, Math.min(1, mate.size + (mate.leaving ? -1 : 1) * (seconds / POP_SECONDS)));
      if (mate.leaving && mate.size === 0) {
        this.remove(mate);
        moving = true;
        continue;
      }
      // A little too big halfway, so it pops.
      const shown = mate.leaving ? mate.size : mate.size + Math.sin(mate.size * Math.PI) * 0.18;
      bear.setSize(shown);

      const walking = mate.to !== null;
      if (mate.to) {
        const dx = mate.to.x - mate.at.x;
        const dz = mate.to.z - mate.at.z;
        const left = Math.hypot(dx, dz);
        const length = Math.min(left, WALK_SPEED * seconds);
        const next = left > 0.02 ? step(level, mate.at, dx / left, dz / left, length) : mate.at;
        const closer = left - Math.hypot(mate.to.x - next.x, mate.to.z - next.z);
        mate.stuckFor = closer < length * 0.05 ? mate.stuckFor + seconds : 0;
        const [mx, mz] = [next.x - mate.at.x, next.z - mate.at.z];
        if (Math.hypot(mx, mz) > 0.001) turnTo(bear.group, Math.atan2(mx, mz), calm ? 1 : seconds * 14);
        mate.at = next;
        if (left - closer < 0.1 || mate.stuckFor > 1.2) {
          mate.to = null;
          mate.late = false;
          this.unsettled = true;
        }
      }
      const part = calm ? 1 : 1 - Math.exp(-seconds * 6);
      mate.shift.x += (mate.shiftTo.x - mate.shift.x) * part;
      mate.shift.z += (mate.shiftTo.z - mate.shift.z) * part;
      const shift = Math.hypot(mate.shiftTo.x - mate.shift.x, mate.shiftTo.z - mate.shift.z);
      const shuffling = shift > 0.15;
      if (walking || shift > 0.01 || size !== mate.size) moving = true;
      bear.group.position.set(mate.at.x + mate.shift.x, 0, mate.at.z + mate.shift.z);
      const watching = mate.watch !== null && !mate.to;
      if (watching && mate.watch) {
        const angle = towards(bear.group.position, mate.watch.from.face);
        if (Math.abs(Math.sin((angle - bear.group.rotation.y) / 2)) > 0.01) moving = true;
        turnTo(bear.group, angle, calm ? 1 : seconds * TURN_SPEED);
      }
      // In calm mode the time stands still at zero, where nobody tilts or leans.
      bear.step(calm && watching ? 0 : time + mate.phase, (walking || shuffling) && !calm, watching ? mate.watch?.from.up : undefined);
      if (bear.detail === "tiny") this.shades.add(bear.group.position.x, bear.group.position.z, shown);
    }
    return moving;
  }

  /** Puts the name tags in place. In a crowd only the nearest ones show, and the one under the mouse. */
  label(camera: Camera, me: Point, mouse: Point | null, taken: Box[]) {
    const away = ({ bear }: Mate) => Math.hypot(bear.group.position.x - me.x, bear.group.position.z - me.z);
    const mates = [...this.mates.values()].sort((a, b) => away(a) - away(b));
    mates.forEach((mate, i) => {
      const { x, z } = mate.bear.group.position;
      const low = mate.watch !== null && mate.watch.from.lowTags && !mate.to;
      const under = mouse && Math.hypot(mate.tag.at.x - mouse.x, mate.tag.at.y + (low ? -10 : 40) - mouse.z) < (low ? 25 : 40);
      mate.tag.setShown(!mate.leaving && (i < TAGS_SHOWN || Boolean(under)));
      const y = low ? LOW_TAG : mate.bear.top - (this.level?.pose ? 0.2 : 0);
      mate.tag.pin(x, y, z, camera, under ? undefined : taken, low);
    });
  }

  dispose() {
    this.leave();
    this.bears = [];
    this.shades.dispose();
  }
}

const towards = (from: Point, to: Point) => Math.atan2(to.x - from.x, to.z - from.z);

/** Turns towards an angle the short way round. */
export function turnTo(object: Group, angle: number, part: number) {
  const now = object.rotation.y;
  const by = Math.atan2(Math.sin(angle - now), Math.cos(angle - now));
  object.rotation.y = now + by * Math.min(1, part);
}
