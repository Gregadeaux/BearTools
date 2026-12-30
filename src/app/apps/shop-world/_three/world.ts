// The 3D world: shows one place at a time, walks your bear through it and says what was clicked.
import {
  BoxGeometry, Color, Mesh, MeshBasicMaterial, Plane, Raycaster, Scene, Vector2, Vector3,
} from "three";
import { WALK_SPEED, type Move, type Place, type ShopData } from "../_lib/types";
import { makeBear } from "./bears";
import { Controls } from "./controls";
import { Crowd, turnTo } from "./crowd";
import { buildDressing } from "./dressing";
import { buildGallery, type Gallery } from "./gallery";
import { buildHub, hubKey } from "./hub";
import { disposeTree, fontReady, lights, makeRenderer } from "./kit";
import { arrival } from "./arrive";
import type { Level, Spot } from "./level";
import { Photos } from "./pictures";
import { Rig } from "./rig";
import { SUN } from "./shades";
import { Tags, type Box } from "./tags";
import type { CreateWorld, FilterId } from "./view";
import { standable, step, type Point } from "./walk";

const SKY = "#bcd3ea";
const FADE_MS = 230;
/** A click on something far away opens it after this long, wherever your bear got to by then. */
const PATIENCE = 1.5;
/** How near your bear has to be for the Enter key. */
const REACH = 4.5;
const SAY_KEYS_MS = 300;
const SAY_AT_MOST_MS = 150;
/** Frames slower than this for a while make the picture less sharp, for older laptops. */
const SLOW_MS = 34;
const SLOW_FRAMES = 90;
/** After this long without anything going on, only the turning models are left, and they need fewer frames. */
const QUIET_AFTER_MS = 400;
const QUIET_FRAME_MS = 30;
/** Real shadows are drawn again every so many frames while nobody moves. */
const SHADOW_FRAMES = 2;
/** Your bear is made as finely as can be when it is this tall on the screen, in pixels. */
const CLOSE_PIXELS = 170;
/** How much the page's bar at the bottom covers: itself, the space under it and a little air above it, in pixels. */
const BAR_MARGIN = 26;
const BAR = 60 + BAR_MARGIN;
const MEASURE_MS = 500;
/** Where your bear is when nobody saw it walk there: in front of the middle of a room. */
const MIDDLE = { x: 0, z: 4.6 };

type Shown = { place: Place; data: ShopData; filter: FilterId };
const flat = (place: Place) => place === "bench" || place.startsWith("idea:");
const numberOf = (place: Place | null, kind: "area" | "idea") =>
  place?.startsWith(`${kind}:`) ? Number(place.slice(kind.length + 1)) : null;
/** The 3D place you see around a place: an idea hangs in its room, and the bench stands on the shop floor. */
const around = ({ place, data }: Shown): Place => {
  if (place === "bench") return "hub";
  const idea = data.pieces.find(({ id }) => id === numberOf(place, "idea"));
  return idea ? `area:${idea.areaId}` : place;
};
const round = (value: number) => Math.round(value * 100) / 100;

export const createWorld: CreateWorld = (host, { me, onGo, onMove, calm }) => {
  const renderer = makeRenderer({ powerPreference: "high-performance" });
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.className = "block size-full cursor-pointer touch-none select-none";
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", "3D shop. Arrow keys walk, Enter opens what you are standing next to.");

  const tags = new Tags();
  const mine = tags.make("me", "You");
  const tip = tags.make("tip");
  const curtain = document.createElement("div");
  curtain.className = "pointer-events-none absolute inset-0 bg-(--toolbox-navy) transition-opacity";
  curtain.style.transitionDuration = calm ? "0ms" : `${FADE_MS}ms`;
  const frame = document.createElement("div");
  frame.className = "absolute inset-0 overflow-hidden";
  frame.append(canvas, tags.layer, curtain);
  if (getComputedStyle(host).position === "static") host.style.position = "relative";
  host.append(frame);

  const scene = new Scene();
  scene.background = new Color(SKY);
  const sun = lights(scene, 30);
  const rig = new Rig();
  /** Something is going on until then, so every frame is drawn. */
  let busyUntil = 0;
  /** Something moved in the last frame, so there is a next one, however long this one took. */
  let moving = false;
  const stir = () => {
    busyUntil = performance.now() + QUIET_AFTER_MS;
  };
  sun.shadow.autoUpdate = false;
  let photos = new Photos(stir);
  const crowd = new Crowd(me.id, tags);

  scene.add(crowd.shadows);

  const bear = makeBear(me.look, "far");
  const skin = new Mesh(new BoxGeometry(1.8, 3, 1.6), new MeshBasicMaterial());
  skin.visible = false;
  scene.add(bear.group, skin);

  let want: Shown | null = null;
  let shown: Shown | null = null;
  let level: Level | null = null;
  let gallery: Gallery | null = null;
  let floorKey = "";
  let changing = false;
  let ready = false;
  let alive = true;
  let lost = false;

  // ---- your bear ----
  let at: Point = { x: 0, z: 0 };
  let to: Point | null = null;
  let then: (() => void) | null = null;
  let walked = 0;
  let walkedByKeys = false;

  const walkTo = (point: Point, after: (() => void) | null = null) => {
    if (!level || level.pose) return;
    to = standable(level, point);
    then = after;
    walked = 0;
    say(to);
  };
  const open = (spot: Spot) => walkTo(spot.at, () => onGo(spot.go));

  // ---- telling the others ----
  let said: Move | null = null;
  let saidAt = 0;
  let saying: ReturnType<typeof setTimeout> | undefined;
  const say = (going: Point, place = shown) => {
    if (!place) return;
    clearTimeout(saying);
    const move: Move = {
      shopId: place.data.shop.id, place: place.place,
      x: round(at.x), z: round(at.z), toX: round(going.x), toZ: round(going.z),
    };
    const same = said && (Object.keys(move) as (keyof Move)[]).every((key) => said?.[key] === move[key]);
    if (same) return;
    const send = () => {
      if (!alive) return;
      said = move;
      saidAt = performance.now();
      onMove(move);
    };
    const wait = said?.place === move.place ? SAY_AT_MOST_MS - (performance.now() - saidAt) : 0;
    if (wait > 0) saying = setTimeout(send, wait);
    else send();
  };

  let heading = "";
  const walkByKeys = (direction: { x: number; z: number }, seconds: number) => {
    if (!level) return;
    to = then = null;
    walkedByKeys = true;
    const { yaw } = rig;
    const length = Math.hypot(direction.x, direction.z);
    const dx = (direction.x * Math.cos(yaw) + direction.z * Math.sin(yaw)) / length;
    const dz = (-direction.x * Math.sin(yaw) + direction.z * Math.cos(yaw)) / length;
    move(step(level, at, dx, dz, WALK_SPEED * seconds), seconds);
    const now = `${direction.x} ${direction.z}`;
    if (now !== heading || performance.now() - saidAt > SAY_KEYS_MS) {
      heading = now;
      // Say a bit further than we are, so the others see one walk and not a row of short ones.
      const ahead = WALK_SPEED * ((SAY_KEYS_MS + 150) / 1000);
      say(standable(level, { x: at.x + dx * ahead, z: at.z + dz * ahead }));
    }
  };

  const move = (next: Point, seconds: number) => {
    const [dx, dz] = [next.x - at.x, next.z - at.z];
    if (Math.hypot(dx, dz) > 0.001) turnTo(bear.group, Math.atan2(dx, dz), calm ? 1 : seconds * 18);
    at = next;
  };

  const stopWalking = () => {
    to = then = null;
    heading = "";
    if (walkedByKeys || (said && (said.toX !== round(at.x) || said.toZ !== round(at.z) || said.x !== said.toX || said.z !== said.toZ)))
      say(at);
    walkedByKeys = false;
  };

  /** One step of your bear. Returns whether it is walking. */
  const walk = (seconds: number): boolean => {
    if (!level || level.pose) return false;
    const keys = changing ? null : controls.direction();
    if (keys) {
      walkByKeys(keys, seconds);
      return true;
    }
    if (walkedByKeys) stopWalking();
    if (!to) return false;
    walked += seconds;
    const [dx, dz] = [to.x - at.x, to.z - at.z];
    const left = Math.hypot(dx, dz);
    if (left < 0.12 || (then && walked > PATIENCE) || walked > 12) {
      const after = then;
      stopWalking();
      after?.();
      return false;
    }
    move(step(level, at, dx / left, dz / left, Math.min(left, WALK_SPEED * seconds)), seconds);
    return true;
  };

  // ---- pointing at things ----
  const ray = new Raycaster();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  let mouse: Point | null = null;
  let hovered: Spot | "me" | null = null;
  const cast = (x: number, y: number) => {
    ray.setFromCamera(new Vector2((x / canvas.clientWidth) * 2 - 1, 1 - (y / canvas.clientHeight) * 2), rig.camera);
  };
  /** What is at this point of the canvas: a thing to open, your own bear, or nothing. */
  const pick = (x: number, y: number): Spot | "me" | null => {
    if (!level || level.pose) return null;
    cast(x, y);
    const hit = ray.intersectObjects(level.spots.map(({ target }) => target), false)[0];
    const self = ray.intersectObject(skin, false)[0];
    // On the shop floor the boxes around the circles are bigger than the circles, so your bear goes first.
    if (self && (!hit || self.distance < hit.distance || shown?.place === "hub")) return "me";
    return level.spots.find(({ target }) => target === hit?.object) ?? null;
  };
  const nearest = (): Spot | null => {
    let best: Spot | null = null;
    let least = REACH;
    for (const spot of level?.spots ?? []) {
      const away = Math.hypot(spot.door.x - at.x, spot.door.z - at.z);
      if (away < least) [best, least] = [spot, away];
    }
    return best;
  };

  const controls = new Controls(canvas, {
    tap(x, y) {
      if (changing || !level) return;
      const picked = pick(x, y);
      if (picked === "me") onGo({ to: "dressing" });
      else if (picked) open(picked);
      else {
        cast(x, y);
        const point = ray.ray.intersectPlane(ground, new Vector3());
        if (point) walkTo(point);
      }
    },
    drag(dx, dy) {
      if (level?.pose) level.pose.turn(dx * 0.012);
      else rig.turn(dx, dy);
    },
    zoom: (times) => rig.zoomBy(times),
    enter() {
      const spot = nearest();
      if (spot && !changing) open(spot);
    },
    hover(point) {
      mouse = point && { x: point.x, z: point.y };
    },
  });

  // ---- going from place to place ----
  const clear = () => {
    crowd.leave();
    if (level) {
      scene.remove(level.root);
      level.dispose();
    }
    level = gallery = null;
    hovered = null;
    to = then = null;
  };

  const shadeAsFarAs = (reach: number) => {
    const { camera } = sun.shadow;
    Object.assign(camera, { left: -reach, right: reach, top: reach, bottom: -reach });
    camera.updateProjectionMatrix();
  };

  const build = (next: Shown, from: Shown | null) => {
    const { place, data, filter } = next;
    if (from && from.data.shop.id !== data.shop.id) {
      photos.dispose();
      photos = new Photos(stir);
    }
    const area = data.areas.find(({ id }) => id === numberOf(place, "area"));
    if (place === "dressing") level = buildDressing();
    else if (area) {
      const idea = from?.data.shop.id === data.shop.id ? numberOf(from.place, "idea") : null;
      level = gallery = buildGallery({ area, data, filter, photos, calm, from: idea });
    } else {
      const came = from?.data.shop.id === data.shop.id ? from.place : null;
      const cameFrom = came === "dressing" || came === "bench" ? came : numberOf(came, "area");
      floorKey = hubKey(data);
      level = buildHub(data, photos, calm, cameFrom, true);
    }
    scene.add(level.root);
    crowd.enter(place, level, level.root, data);
    at = arrival(level, me.id, crowd.standing());
    bear.group.rotation.y = 0.3;
    mine.setShown(!level.pose);
    tip.setShown(false);
    if (level.pose) level.pose.place(bear.group);
    rig.reset(level.view);
    shadeAsFarAs(level.shade);
  };

  /** Brings the screen in line with what the page asked for last. */
  const change = () => {
    if (changing || !want || !ready || !alive) return;
    const covered = curtain.style.opacity !== "0";
    changing = true;
    curtain.style.opacity = "1";
    setTimeout(() => {
      changing = false;
      if (!alive || !want) return;
      const from = shown;
      clear();
      shown = want;
      controls.release();
      if (!flat(shown.place)) build(shown, from);
      else if (!from || from.data.shop.id !== shown.data.shop.id || around(from) !== around(shown)) at = MIDDLE;
      say(at);
      stir();
      sun.shadow.needsUpdate = true;
      wake();
      if (level) renderOnce();
      curtain.style.opacity = "0";
    }, calm || covered || !level ? 0 : FADE_MS);
  };

  const refresh = (data: ShopData, filter: FilterId) => {
    if (!shown) return;
    shown = { ...shown, data, filter };
    if (!level) return;
    stir();
    if (gallery) {
      gallery.update(data, filter);
      crowd.refresh(data);
      rig.adjust(gallery.view);
      at = standable(gallery, at);
    } else if (shown.place === "hub") {
      const key = hubKey(data);
      if (key === floorKey) return crowd.refresh(data);
      floorKey = key;
      const old = level;
      level = buildHub(data, photos, calm, null, false);
      scene.add(level.root);
      crowd.rebuilt(level, level.root, data);
      scene.remove(old.root);
      old.dispose();
      rig.adjust(level.view);
      at = standable(level, at);
      hovered = null;
      if (to) to = standable(level, to);
    }
  };

  // ---- drawing ----
  let request = 0;
  let last = 0;
  let lastFrame = 0;
  let drawn = 0;
  let clock = 0;
  let sharpness = renderer.getPixelRatio();
  let slow = 0;

  let bar = BAR;
  let measuredAt = 0;
  /** The page's bar has one row or two, and comes in a moment after the place. */
  const measureBar = () => {
    if (performance.now() - measuredAt < MEASURE_MS) return false;
    measuredAt = performance.now();
    const height = document.querySelector<HTMLElement>(".sw-dock")?.offsetHeight ?? 0;
    const next = height ? height + BAR_MARGIN : BAR;
    if (next === bar) return false;
    bar = next;
    return true;
  };

  /** Returns false while there is no room to draw in. */
  const resize = () => {
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (!width || !height) return false;
    const ratio = renderer.getPixelRatio();
    if (measureBar()) {
      rig.resize(width, height, bar);
      stir();
    }
    if (canvas.width !== Math.floor(width * ratio) || canvas.height !== Math.floor(height * ratio)) {
      renderer.setSize(width, height, false);
      tags.resize(width, height);
      rig.resize(width, height, bar);
      stir();
    }
    return true;
  };
  const tall = (x: number, z: number) => {
    const { position, fov } = rig.camera;
    const away = Math.hypot(position.x - x, position.y - 1.5, position.z - z);
    return ((3 / away) * frame.clientHeight) / (2 * Math.tan((fov * Math.PI) / 360));
  };

  /** Turns the sharpness down on computers that can't keep up. */
  const keepUp = (milliseconds: number) => {
    slow = milliseconds > SLOW_MS && milliseconds < 400 ? slow + 1 : Math.max(0, slow - 2);
    if (slow < SLOW_FRAMES || sharpness <= 1) return;
    slow = 0;
    sharpness = Math.max(1, sharpness * 0.75);
    renderer.setPixelRatio(sharpness);
  };

  const showTips = () => {
    if (!level || level.pose) return;
    if (controls.byKeyboard) hovered = document.activeElement === canvas ? nearest() : null;
    else hovered = mouse && !changing ? pick(mouse.x, mouse.z) : null;
    tip.setShown(hovered !== null);
    if (hovered === "me") {
      tip.setText("Change your outfit");
      tip.pin(at.x, bear.top + 1.1, at.z, rig.camera);
    } else if (hovered) {
      const { position, geometry } = hovered.target;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      tip.setText(hovered.tip);
      tip.pin(position.x, position.y + (geometry.boundingBox?.max.y ?? 0) + 0.2, position.z, rig.camera);
    }
  };

  const renderOnce = (milliseconds = 0) => {
    if (!level || !resize()) return;
    const seconds = Math.min(0.05, milliseconds / 1000);
    clock += seconds;
    const time = calm ? 0 : clock;
    const walking = walk(seconds);
    if (!level) return;

    let gliding = false;
    if (level.pose) {
      level.pose.aim(rig.camera, frame.clientWidth, frame.clientHeight, bear.top, calm ? 1 : seconds);
      sun.position.copy(SUN);
      sun.target.position.set(0, 0, 0);
    } else {
      bear.group.position.set(at.x, 0, at.z);
      gliding = rig.update(seconds, at.x, calm);
      sun.position.set(rig.look.x + SUN.x, SUN.y, rig.look.z + SUN.z);
      sun.target.position.set(rig.look.x, 0, rig.look.z);
    }
    const detail = level.pose || tall(at.x, at.z) > CLOSE_PIXELS ? "near" : "far";
    if (detail !== bear.detail) bear.setDetail(detail);
    bear.step(time, walking && !calm);
    skin.position.set(at.x, 1.5, at.z);
    skin.updateMatrixWorld();
    const settling = level.tick(time, seconds, rig.look.x);
    const milling = crowd.tick(time, seconds, calm, walking ? null : at, tall);
    moving = walking || gliding || settling || milling;
    if (moving) stir();
    const taken: Box[] = [];
    if (!level.pose) mine.pin(at.x, bear.top, at.z, rig.camera, taken);
    crowd.label(rig.camera, at, mouse, taken);
    showTips();
    if (performance.now() < busyUntil || ++drawn % SHADOW_FRAMES === 0) sun.shadow.needsUpdate = true;
    renderer.render(scene, rig.camera);
  };

  const loop = (now: number) => {
    request = 0;
    const milliseconds = last ? now - last : 0;
    if (lastFrame) keepUp(now - lastFrame);
    lastFrame = now;
    resize();
    // When all is quiet the models still turn, but nobody misses half of the frames. In calm mode nothing turns.
    const pause = moving || now < busyUntil || !last ? 0 : calm ? Infinity : QUIET_FRAME_MS;
    if (milliseconds >= pause) {
      last = now;
      renderOnce(milliseconds);
    }
    wake();
  };
  /** Keeps drawing while there is something to see, and does nothing at all otherwise. */
  const wake = () => {
    const run = alive && level !== null && !document.hidden && !lost;
    if (run && !request) request = requestAnimationFrame(loop);
    if (run) return;
    cancelAnimationFrame(request);
    request = 0;
    last = lastFrame = 0;
  };

  const listening = new AbortController();
  for (const type of ["pointerdown", "pointermove", "pointerup", "pointerleave", "wheel", "focus", "blur"])
    canvas.addEventListener(type, stir, { signal: listening.signal, passive: true });
  window.addEventListener("keydown", stir, { signal: listening.signal });
  document.addEventListener("visibilitychange", wake, { signal: listening.signal });
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault();
      lost = true;
      wake();
    },
    { signal: listening.signal },
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      lost = false;
      stir();
      sun.shadow.needsUpdate = true;
      wake();
    },
    { signal: listening.signal },
  );
  void fontReady().then(() => {
    ready = true;
    change();
  });

  return {
    show(place, data, filter) {
      const now = want ?? shown;
      want = { place, data, filter };
      if (now && now.place === place && now.data.shop.id === data.shop.id) {
        if (!changing) refresh(data, filter);
      } else change();
    },
    update(data, filter) {
      if (want) want = { ...want, data, filter };
      if (changing) return;
      if (shown && shown.data.shop.id !== data.shop.id) change();
      else refresh(data, filter);
    },
    setBears(bears, people) {
      stir();
      crowd.set(bears, people);
    },
    setLook(look) {
      stir();
      if (bear.dress(look) && !calm) bear.hop(clock);
    },
    dispose() {
      if (!alive) return;
      alive = false;
      listening.abort();
      clearTimeout(saying);
      clear();
      wake();
      controls.dispose();
      photos.dispose();
      bear.dispose();
      crowd.dispose();
      disposeTree(skin);
      disposeTree(scene);
      sun.dispose();
      renderer.dispose();
      frame.remove();
    },
  };
};
