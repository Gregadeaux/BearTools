// The other robots. They drive the same robot as you, through the same wheels and motors. What makes them beatable
// is human too: they see you a moment late, guess where you are going, and commit to it.
import { CHASSIS, STICKS } from "./drive-config";
import { BARRIER, FIELD, LANES, OBSTACLES, ZONE_DEPTH } from "./field";
import { goalPoint, type Goal } from "./goals";
import { clamp, distance, length, wrap, type Vec } from "./math";
import { along, findPath, pathLength } from "./navigate";
import type { Command, Robot } from "./physics";
import { LEVELS, type Level, type Strategy } from "./scenarios";

type Seen = { time: number; x: number; y: number; vx: number; vy: number };
type Play = Exclude<Strategy, "mixed" | "smart">;
export type Defender = {
  robot: Robot;
  strategy: Strategy;
  level: Level;
  random: () => number;
  /** What it saw of you, oldest first. It acts on the newest one older than its reaction time. */
  memory: Seen[];
  /** What it is doing now, and until when if it chose that itself. */
  play: Play;
  playUntil: number;
  /** Backing away until then, after a hit or a pin. */
  backUntil: number;
  /** Seconds of touching you without a break. */
  touching: number;
  /** Seconds of holding you against something. Forgotten only after it backs off. */
  pinning: number;
  /** The gap it has chosen, and until when it sticks with it. */
  lane: number;
  laneUntil: number;
  /** For a runner: on its way out of its zone again. */
  leaving: boolean;
  side: 1 | -1;
  sideUntil: number;
  wobble: Vec;
};

export type Situation = {
  time: number;
  player: Robot;
  goal: Goal;
  /** The other defenders. */
  partners: Vec[];
  touching: boolean;
  pinned: boolean;
};

/** Lets go before the 3 seconds after which pinning is a foul. */
const PIN_LIMIT = 2.5;
const STALEMATE = 4;
const REACH = CHASSIS.half * 2;
const MIXED: Play[] = ["shadow", "ram", "pin", "gate", "chase"];
/** What the robot manages, in m/s² and m/s. It can brake harder than this, but then it slides past its mark. */
const SPEEDING_UP = 2.8;
const BRAKING = 4.5;
const CRUISE = 4.3;
/** Seconds. How much later you could be at a gap before an elite one stops caring about it. */
const HEDGE = 0.1;

export function makeDefender(robot: Robot, strategy: Strategy, level: Level, random: () => number): Defender {
  return {
    robot, strategy, level, random, memory: [], play: strategy === "mixed" || strategy === "smart" ? "shadow" : strategy,
    playUntil: 0, backUntil: 0, touching: 0, pinning: 0, lane: -1, laneUntil: 0, leaving: false, side: random() < 0.5 ? 1 : -1,
    sideUntil: 0, wobble: { x: 0, y: 0 },
  };
}

type Move = {
  to: Vec;
  heading: number;
  /** Drive through the point instead of stopping at it. */
  through?: boolean;
  /** Stand still with the wheels in an X. */
  lock?: boolean;
};

const pace = (me: Defender) => STICKS.speed * LEVELS[me.level].speed * 0.8;

/** Decides what the robot's driver does with the sticks. Call it 50 times a second. */
export function think(me: Defender, now: Situation, dt: number): Command {
  const level = LEVELS[me.level];
  const { player, goal, time } = now;
  me.memory.push({ time, x: player.x, y: player.y, vx: player.vx, vy: player.vy });
  while (me.memory.length > 1 && me.memory[1].time <= time - level.reaction) me.memory.shift();
  const seen = me.memory[0];

  me.touching = now.touching ? me.touching + dt : 0;
  if (now.pinned) me.pinning += dt;
  else if (distance(me.robot, player) > 1.8) me.pinning = 0;
  for (const axis of ["x", "y"] as const)
    me.wobble[axis] += (me.random() - 0.5) * level.wobble * 0.5 - me.wobble[axis] * dt * 1.5;
  if (time > me.sideUntil) {
    me.side = me.random() < 0.5 ? 1 : -1;
    me.sideUntil = time + 1.5 + me.random() * 2;
  }

  if (me.strategy === "mixed" && time > me.playUntil) {
    me.play = MIXED[Math.floor(me.random() * MIXED.length)];
    me.playUntil = time + 2.5 + me.random() * 2.5;
  }
  if (me.strategy === "smart" && time > me.playUntil) {
    me.play = bestPlay(me, seen, goal);
    me.playUntil = time + 0.4;
  }

  if (me.pinning > PIN_LIMIT && time > me.backUntil) me.backUntil = time + 1.6;
  // Two robots that only push each other get nowhere. Unless it is blocking, it lets go and tries again.
  const blocking = me.play === "shadow" || me.play === "gate";
  if (!blocking && me.touching > STALEMATE && length({ x: player.vx, y: player.vy }) < 0.3) me.backUntil = time + 0.7;
  const back = time < me.backUntil;
  const move = back ? retreat(me, seen) : plays[me.play](me, seen, now);
  return drive(me, move, back ? 0.8 : 1);
}

/** What an experienced defender would do right now. */
function bestPlay(me: Defender, seen: Seen, goal: Goal): Play {
  const far = distance(me.robot, seen);
  const speed = length({ x: seen.vx, y: seen.vy });
  if (nearestWall(seen).far < 0.9 && far < 1.8 && speed < 2) return "pin";
  const target = goalPoint(goal, seen);
  const mine = pathLength(findPath(me.robot, target));
  const yours = pathLength(findPath(seen, target));
  // Behind you there is nothing left to block.
  if (mine > yours + 0.3) return "chase";
  const crossing = Math.abs(wrap(Math.atan2(seen.vy, seen.vx) - toward(seen, me.robot)));
  return speed > 2.5 && far < 4 && crossing > 0.7 && crossing < 2 ? "ram" : "shadow";
}

const plays: Record<Play, (me: Defender, seen: Seen, now: Situation) => Move> = {
  shadow(me, seen, { goal, partners }) {
    const lead = 0.3 * LEVELS[me.level].lead;
    const from = { x: seen.x + seen.vx * lead, y: seen.y + seen.vy * lead };
    const path = findPath(from, goalPoint(goal, from));
    const ahead = along(path, 1);
    // A strategist falls back to the gaps. One that only shadows you comes out to meet you, even at the highest level.
    const keeper = me.strategy === "smart" ? cover(me, seen, goal, partners) : null;
    return slide(me, seen, ahead) ?? brace(me, seen, ahead) ?? keeper ?? block(me, seen, path);
  },

  bully(me, seen, { time }) {
    // Shoves through your middle. Once that stops moving you it backs off for another run-up.
    if (me.touching > 0.9) {
      me.backUntil = time + 0.9;
      return retreat(me, seen);
    }
    return { to: beyond(me.robot, seen, 1), heading: toward(me.robot, seen), through: true };
  },

  ram(me, seen, { goal, time }) {
    if (me.touching > 0.45) {
      me.backUntil = time + 0.55;
      return retreat(me, seen);
    }
    const aim = intercept(me, seen);
    if (LEVELS[me.level].covers) {
      // A hit from behind would only push you home, so it gets in front of you first.
      const path = findPath(seen, goalPoint(goal, seen));
      if (Math.abs(wrap(toward(me.robot, aim) - toward(seen, along(path, 1)))) < 1) return block(me, seen, path);
    }
    return { to: beyond(me.robot, aim, 1), heading: toward(me.robot, aim), through: true };
  },

  hunt(me, seen) {
    const aim = intercept(me, seen);
    return { to: beyond(me.robot, aim, 0.3), heading: toward(me.robot, aim), through: true };
  },

  pin(me, seen, now) {
    const { goal } = now;
    const wall = nearestWall(seen);
    // Away from walls there is nothing to pin against, so it steers you toward one.
    if (wall.far > 1.6) {
      const move = plays.shadow(me, seen, now);
      return { ...move, to: { x: move.to.x + wall.away.x * 0.4, y: move.to.y + wall.away.y * 0.4 } };
    }
    // Wedged across your front corner: back into the wall and back where you came from at once.
    const way = along(findPath(seen, goalPoint(goal, seen)), 1);
    const { lead, reaction } = LEVELS[me.level];
    const wallward = { x: -wall.away.y, y: wall.away.x };
    const sign = Math.sign((way.x - seen.x) * wallward.x + (way.y - seen.y) * wallward.y) || 1;
    const ahead = (0.4 + 0.6 * lead) * sign;
    const size = Math.hypot(1, ahead);
    const from = { x: (wall.away.x + wallward.x * ahead) / size, y: (wall.away.y + wallward.y * ahead) / size };
    const late = (reaction + 0.15) * lead;
    const you = { x: seen.x + seen.vx * late, y: seen.y + seen.vy * late };
    const stand = { x: you.x + from.x * REACH * 1.15, y: you.y + from.y * REACH * 1.15 };
    const heading = Math.atan2(-from.y, -from.x);
    if (distance(me.robot, stand) > 0.45) return { to: stand, heading, through: true };
    return { to: { x: you.x - from.x * 0.5, y: you.y - from.y * 0.5 }, heading, through: true };
  },

  gate(me, seen, now) {
    const { goal, partners } = now;
    if (goal.type !== "home" && goal.type !== "out") return plays.shadow(me, seen, now);
    const home = goal.type === "home";
    const line = home ? BARRIER.far + 0.55 : BARRIER.near - 0.55;
    const past = home ? seen.x < BARRIER.far + 0.2 : seen.x > BARRIER.near - 0.2;
    if (past) return plays.chase(me, seen, now);

    const y = seen.y + seen.vy * 0.45 * LEVELS[me.level].lead;
    const off = (lane: (typeof LANES)[number]) => Math.max(0, Math.abs(lane.y - y) - lane.half);
    const lane = LANES.reduce((best, one) => (off(one) < off(best) ? one : best));
    const ready = brace(me, seen, { x: home ? BARRIER.near : BARRIER.far, y: lane.y }) ?? cover(me, seen, goal, partners);
    if (ready) return ready;
    const room = Math.max(0, lane.half - CHASSIS.half);
    return { to: { x: line, y: clamp(y, lane.y - room, lane.y + room) }, heading: home ? 0 : Math.PI };
  },

  chase(me, seen, { goal }) {
    const speed = length({ x: seen.vx, y: seen.vy });
    const way = speed > 0.5 ? Math.atan2(seen.vy, seen.vx) : toward(seen, goalPoint(goal, seen));
    const { reaction, lead } = LEVELS[me.level];
    const late = (reaction + distance(me.robot, seen) * 0.08) * lead;
    const x = seen.x + seen.vx * late;
    const y = seen.y + seen.vy * late;
    // Off center, so the push also turns you.
    const corner = { x: x - Math.sin(way) * 0.38 * me.side, y: y + Math.cos(way) * 0.38 * me.side };
    return { to: beyond(me.robot, corner, 0.7), heading: way, through: true };
  },

  /** Not a defender: it goes back and forth between midfield and the red zone, and you are in the way. */
  run(me, seen, { time }) {
    // Worked out as if it were blue.
    const turned = (p: Vec): Vec => ({ x: FIELD.length - p.x, y: FIELD.width - p.y });
    const here = turned(me.robot);
    const you = turned({ x: seen.x + seen.vx * 0.15, y: seen.y + seen.vy * 0.15 });
    const line = me.leaving ? BARRIER.near - 0.45 : BARRIER.far + 0.45;
    if (me.touching > 0.5 && length({ x: me.robot.vx, y: me.robot.vy }) < 0.5) {
      // Stuck on you: give this gap up for a while.
      me.laneUntil = time + 1.2;
      me.backUntil = time + 0.35;
      me.lane = pickLane(me, here, you, line, me.lane);
    } else if (me.lane < 0 || time > me.laneUntil) {
      me.lane = pickLane(me, here, you, line);
      me.laneUntil = time + LEVELS[me.level].reaction * 2;
    }
    const { y } = LANES[me.lane];
    const beside = Math.abs(here.y - y) < 0.35;
    const inside = beside && (me.leaving ? here.x > BARRIER.near - 0.5 : here.x < BARRIER.far + 0.5);
    const through = me.leaving ? here.x > BARRIER.far : here.x < BARRIER.near;
    const end = me.leaving ? BARRIER.far + 1.6 : ZONE_DEPTH - 1.5;
    const aim = through ? { x: end, y: here.y } : inside ? { x: end, y } : { x: line, y };
    return { to: turned(through || inside ? aim : dodge(here, you, aim)), heading: 0, through: true };
  },
};

/** The gap it can reach before you do. */
function pickLane(me: Defender, here: Vec, you: Vec, line: number, not = -1): number {
  const cost = LANES.map((lane, i) => {
    const door = { x: line, y: lane.y };
    const mine = distance(here, door);
    const late = mine + 0.5 - Math.max(0, distance(you, door) - REACH);
    return mine + 2 * clamp(late, 0, 1.5) + (i === not ? 10 : 0) - (i === me.lane ? 0.4 : 0);
  });
  return cost.indexOf(Math.min(...cost));
}

/** Leans the way around another robot that stands in the way. */
function dodge(here: Vec, other: Vec, aim: Vec): Vec {
  const far = distance(here, other);
  const way = toward(here, aim);
  const off = wrap(toward(here, other) - way);
  if (far > 2.2 || far > distance(here, aim) + 0.5 || Math.abs(off) > 1.2) return aim;
  const turn = (off > 0 ? -1 : 1) * clamp((2.2 - far) / 1, 0.3, 1) * 1.3;
  return { x: here.x + Math.cos(way + turn) * 1.5, y: clamp(here.y + Math.sin(way + turn) * 1.5, 0.5, FIELD.width - 0.5) };
}

/**
 * How an elite one guards the gaps, like a goalkeeper: it stays near the line, between the gaps, and closer to the
 * ones you could reach first at the speed you already have. Only a move you really make pulls it across.
 */
function cover(me: Defender, seen: Seen, goal: Goal, partners: Vec[]): Move | null {
  const home = goal.type === "home";
  if (!LEVELS[me.level].covers || !(home || goal.type === "out")) return null;
  const line = home ? BARRIER.far : BARRIER.near;
  const out = home ? 1 : -1;
  if ((seen.x - line) * out < 0.5) return null;
  // Through the nearest part of each gap, with room for your bumpers.
  const ways = LANES.map(({ y, half }) => clamp(seen.y, y - half + CHASSIS.half, y + half - CHASSIS.half));
  const soon = ways.map((y) => arrival(seen, { x: seen.vx, y: seen.vy }, { x: line + out * 0.5, y }));
  const first = Math.min(...soon);
  const spot = (y: number): Vec => ({ x: line + out * 0.8, y });
  // Two of them split the gaps: each leaves a gap to a partner who is closer to it and still in front of you.
  const guards = partners.filter((one) => (seen.x - one.x) * out > CHASSIS.half);
  const taken = ways.map((y) => guards.some((one) => distance(one, spot(y)) < Math.min(1.2, distance(me.robot, spot(y)))));
  const weights = soon.map((time, i) => Math.exp((first - time) / HEDGE) * (taken[i] ? 0.05 : 1));
  const sum = weights.reduce((a, b) => a + b);
  const y = ways.reduce((total, way, i) => total + way * (weights[i] / sum), 0);
  return { to: spot(y), heading: home ? 0 : Math.PI };
}

/** Roughly how many seconds a moving robot needs to get to a point. */
function arrival(from: Vec, speed: Vec, to: Vec): number {
  const far = distance(from, to);
  if (far < 0.01) return 0;
  const way = { x: (to.x - from.x) / far, y: (to.y - from.y) / far };
  const toward = speed.x * way.x + speed.y * way.y;
  const aside = Math.abs(speed.x * way.y - speed.y * way.x);
  // Going the wrong way it has to stop first.
  const turning = Math.max(0, -toward) / BRAKING;
  const start = Math.max(0, toward);
  const road = far + (Math.max(0, -toward) * turning) / 2;
  const full = (CRUISE ** 2 - start ** 2) / (2 * SPEEDING_UP);
  const driving = road < full
    ? (Math.sqrt(start ** 2 + 2 * SPEEDING_UP * road) - start) / SPEEDING_UP
    : (CRUISE - start) / SPEEDING_UP + (road - full) / CRUISE;
  return turning + driving + aside / BRAKING / 2;
}

/** When you go around an elite one, it goes along sideways and stays in front of you. */
function slide(me: Defender, seen: Seen, ahead: Vec): Move | null {
  if (!LEVELS[me.level].slides || distance(me.robot, seen) > 1.3) return null;
  const way = toward(seen, ahead);
  const off = Math.abs(wrap(toward(seen, me.robot) - way));
  const aside = Math.abs(seen.vy * Math.cos(way) - seen.vx * Math.sin(way));
  if (off > 0.75 || (off < 0.25 && aside < 0.4)) return null;
  const soon = 0.35;
  const to = {
    x: seen.x + seen.vx * soon + Math.cos(way) * REACH * 0.9,
    y: seen.y + seen.vy * soon + Math.sin(way) * REACH * 0.9,
  };
  return { to, heading: toward(me.robot, seen), through: true };
}

/** In front of you and close: holds its ground, where stopping would let you shove it along. */
function brace(me: Defender, seen: Seen, ahead: Vec): Move | null {
  const far = distance(me.robot, seen);
  if (far > (LEVELS[me.level].covers ? 1.3 : 1.9)) return null;
  const off = Math.abs(wrap(toward(seen, me.robot) - toward(seen, ahead)));
  if (off > 0.5) return null;
  const heading = toward(me.robot, seen);
  // Wheels in an X hold better than motors push.
  if (LEVELS[me.level].plants && off < 0.25 && me.touching > LEVELS[me.level].reaction) return { to: seen, heading, lock: true };
  const late = LEVELS[me.level].reaction * LEVELS[me.level].lead;
  return { to: beyond(me.robot, { x: seen.x + seen.vx * late, y: seen.y + seen.vy * late }, 0.5), heading, through: true };
}

/** Goes to the first point of your path that it reaches before you do. */
function block(me: Defender, seen: Seen, path: Vec[]): Move {
  const yours = Math.max(1.5, length({ x: seen.vx, y: seen.vy }));
  const long = pathLength(path);
  let to = path[path.length - 1];
  for (let far = 0.9; far < long; far += 0.3) {
    const point = along(path, far);
    if (distance(me.robot, point) / pace(me) > far / yours) continue;
    to = point;
    break;
  }
  return { to, heading: toward(to, seen) };
}

function retreat(me: Defender, seen: Seen): Move {
  const away = Math.atan2(me.robot.y - seen.y, me.robot.x - seen.x);
  const to = {
    x: clamp(seen.x + Math.cos(away) * 2.3, 0.6, FIELD.length - 0.6),
    y: clamp(seen.y + Math.sin(away) * 2.3, 0.6, FIELD.width - 0.6),
  };
  return { to, heading: me.robot.heading };
}

/** Where you will be when it gets there, if you keep going. */
function intercept(me: Defender, seen: Seen): Vec {
  let time = distance(me.robot, seen) / pace(me);
  for (let i = 0; i < 3; i++)
    time = distance(me.robot, { x: seen.x + seen.vx * time, y: seen.y + seen.vy * time }) / pace(me);
  const { reaction, lead } = LEVELS[me.level];
  const ahead = Math.min(1, time + reaction) * lead;
  return {
    x: clamp(seen.x + seen.vx * ahead, 0.45, FIELD.length - 0.45),
    y: clamp(seen.y + seen.vy * ahead, 0.45, FIELD.width - 0.45),
  };
}

const toward = (from: Vec, to: Vec) => Math.atan2(to.y - from.y, to.x - from.x);

function beyond(from: Vec, to: Vec, by: number): Vec {
  const far = Math.max(0.01, distance(from, to));
  return { x: to.x + ((to.x - from.x) / far) * by, y: to.y + ((to.y - from.y) / far) * by };
}

function nearestWall(p: Vec): { far: number; away: Vec } {
  const options = [
    { far: p.x, away: { x: 1, y: 0 } }, { far: FIELD.length - p.x, away: { x: -1, y: 0 } },
    { far: p.y, away: { x: 0, y: 1 } }, { far: FIELD.width - p.y, away: { x: 0, y: -1 } },
  ];
  for (const box of OBSTACLES) {
    if (p.y > box.y0 && p.y < box.y1)
      options.push(p.x < (box.x0 + box.x1) / 2
        ? { far: box.x0 - p.x, away: { x: -1, y: 0 } } : { far: p.x - box.x1, away: { x: 1, y: 0 } });
    if (p.x > box.x0 && p.x < box.x1)
      options.push(p.y < (box.y0 + box.y1) / 2
        ? { far: box.y0 - p.y, away: { x: 0, y: -1 } } : { far: p.y - box.y1, away: { x: 0, y: 1 } });
  }
  return options.reduce((best, one) => (one.far < best.far ? one : best));
}

function drive(me: Defender, move: Move, share: number): Command {
  if (move.lock) return { vx: 0, vy: 0, omega: 0, lock: true };
  const { robot } = me;
  const path = findPath(robot, move.to);
  const next = path[1];
  const left = pathLength(path);
  const top = STICKS.speed * LEVELS[me.level].speed * share;
  // Slows down early enough to stop, unless it means to hit.
  const speed = move.through ? top : Math.min(top, left * 6, Math.sqrt(2 * BRAKING * left));
  const way = toward(robot, next);
  const close = distance(robot, next) < 0.01;
  // In a tight gap it drives square to the field, or its corners catch.
  const squeezed = OBSTACLES.some((box) =>
    robot.x > box.x0 - 0.8 && robot.x < box.x1 + 0.8 && robot.y > box.y0 - 1.4 && robot.y < box.y1 + 1.4);
  const quarter = Math.PI / 2;
  const heading = squeezed ? Math.round(robot.heading / quarter) * quarter : move.heading;
  // Any side will do for blocking, so it takes the nearest one.
  const error = wrap((heading - robot.heading) * 4) / 4;
  return {
    vx: close ? 0 : Math.cos(way) * speed + me.wobble.x,
    vy: close ? 0 : Math.sin(way) * speed + me.wobble.y,
    omega: clamp(error * 8, -6, 6),
    lock: false,
  };
}
