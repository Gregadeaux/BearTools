// One run of a scenario: the robots, the cones, the clock and the score. No drawing and no browser in here, so it
// also runs in Node.
import { bumpCone, makeCone, slideCone, type Cone } from "./cones";
import { makeDefender, think, type Defender } from "./defender";
import { toCommand, type Sticks } from "./driver-input";
import { inRedZone, meets, outOfRed, type Goal } from "./goals";
import { makeRandom, type Vec } from "./math";
import { command, hitField, hitRobots, makeRobot, step, STEP, type Command, type Robot } from "./physics";
import type { Level, Scenario } from "./scenarios";
import type { Score } from "./scoring";

/** The sticks reach the robot 50 times a second. Modules get a new command 250 times a second. */
const PACKET = 20;
const CONTROL = 4;
/** Newtons between robots that count as touching, and as a hit. */
const TOUCH = 40;
const HIT = 1500;
/** Seconds to stand still in a parking box, and of pinning that make a foul. */
const PARKED = 0.5;
const PIN_FOUL = 3;

export type Trace = { player: Vec[]; defenders: Vec[][] };
export type Ending =
  | "done" /** Everything finished, or the clock ran out on a run that lasts a fixed time. */
  | "late" /** Out of time before the finish, so there is no score. */
  | "touched" | "scored" | "foul";
export type Result = { ending: Ending; score: Score | null; hits: number; cones: number; trace: Trace };

export type SimOptions = { scenario: Scenario; level: Level; seed: number };

export class Sim {
  readonly scenario: Scenario;
  readonly player: Robot;
  readonly defenders: Defender[];
  readonly cones: Cone[];
  time = 0;
  /** Goals reached so far, and when the last one was. When you play defense, the red robot's trips. */
  reached = 0;
  reachedAt = 0;
  /** Seconds that counted, for scenarios scored that way. */
  held = 0;
  /** Whether this very moment counts. */
  onTarget = false;
  hits = 0;
  conesHit = 0;
  /** How long the robot that should keep moving has been held still: you, or the one you defend against. */
  pinnedFor = 0;
  result: Result | null = null;

  private ticks = 0;
  private sent: Command = { vx: 0, vy: 0, omega: 0, lock: false };
  /**
   * On its way through the driver station, the radio and the robot's code. With the wait for the next packet that makes about
   * 30 ms, and a picture on a screen adds some more. LOGS: 15 ms in the robot. The rest is an ESTIMATE, as no log shows it.
   */
  private waiting: Command[] = [this.sent];
  private orders: Command[];
  /** Since the last packet: which defenders touch you, and who is against something solid (you, then each defender). */
  private touching: boolean[];
  private walled: boolean[];
  private lastHit: number[];
  private trace: Trace;
  private before: Vec;
  private parked = 0;

  constructor({ scenario, level, seed }: SimOptions) {
    this.scenario = scenario;
    this.player = makeRobot(scenario.start);
    this.before = { ...scenario.start };
    this.cones = scenario.cones.map(makeCone);
    const random = makeRandom(seed);
    this.defenders = scenario.defenders.map((one) => makeDefender(makeRobot(one), one.strategy, level, random));
    this.orders = this.defenders.map(() => this.sent);
    this.touching = this.defenders.map(() => false);
    this.walled = [false, ...this.touching];
    this.lastHit = this.defenders.map(() => -1);
    this.trace = { player: [], defenders: this.defenders.map(() => []) };
  }

  /** Which of the scenario's goals is next. */
  get goalNumber(): number {
    const { goals, score } = this.scenario;
    return score === "trips" ? this.reached % goals.length : Math.min(this.reached, goals.length - 1);
  }

  get goal(): Goal {
    return this.scenario.goals[this.goalNumber];
  }

  /** The score if the run ended now. */
  get score(): Score {
    const time = Math.round(this.time * 1000);
    switch (this.scenario.score) {
      case "cones": return { value: this.conesHit, time };
      case "hits": return { value: this.hits, time };
      case "trips": return { value: this.reached, time: Math.round(this.reachedAt * 1000) };
      case "held": return { value: Math.round(this.held * 1000), time };
      default: return { value: time, time };
    }
  }

  /** Moves everything forward by a number of milliseconds. */
  advance(milliseconds: number, sticks: Sticks) {
    for (let i = 0; i < milliseconds && !this.result; i++) this.tick(sticks);
  }

  private tick(sticks: Sticks) {
    const { player, defenders, cones } = this;
    if (this.ticks % PACKET === 0) {
      this.waiting.push(toCommand(sticks));
      this.sent = this.waiting.shift()!;
      this.watchPin(PACKET * STEP);
      defenders.forEach((defender, i) => {
        const touching = this.touching[i];
        const pinned = this.pinnedFor > 0 && touching;
        const partners = defenders.filter((one) => one !== defender).map((one) => one.robot);
        const now = { time: this.time, player, goal: this.goal, partners, touching, pinned };
        this.orders[i] = think(defender, now, PACKET * STEP);
        this.touching[i] = false;
      });
      this.walled.fill(false);
    }
    if (this.ticks % CONTROL === 0) {
      command(player, this.sent);
      defenders.forEach((defender, i) => command(defender.robot, this.orders[i]));
      for (const cone of cones) {
        if (bumpCone(cone, player)) this.conesHit++;
        for (const { robot } of defenders) bumpCone(cone, robot);
        slideCone(cone, CONTROL * STEP);
      }
    }
    if (this.ticks % 100 === 0) {
      this.trace.player.push({ x: player.x, y: player.y });
      defenders.forEach(({ robot }, i) => this.trace.defenders[i].push({ x: robot.x, y: robot.y }));
    }

    if (hitField(player) > TOUCH) this.walled[0] = true;
    defenders.forEach(({ robot }, i) => {
      if (hitField(robot) > TOUCH) this.walled[i + 1] = true;
      for (let j = 0; j < i; j++) hitRobots(robot, defenders[j].robot);
      this.feel(i, hitRobots(player, robot));
    });
    step(player, STEP);
    for (const { robot } of defenders) step(robot, STEP);

    this.ticks++;
    this.time = this.ticks * STEP;
    this.judge();
  }

  private feel(i: number, force: number) {
    if (force > TOUCH) this.touching[i] = true;
    if (force > HIT) {
      // A bounce or a long shove is still one hit.
      if (this.time - this.lastHit[i] > 0.4) this.hits++;
      this.lastHit[i] = this.time;
    }
  }

  /** Pinned: squeezed between another robot and something solid, and getting nowhere while trying to. */
  private watchPin(dt: number) {
    const guard = this.goal.type === "guard";
    const robot = guard ? this.defenders[0].robot : this.player;
    const order = guard ? this.orders[0] : this.sent;
    const squeezed = this.walled[guard ? 1 : 0] && this.touching.some(Boolean);
    const stuck = Math.hypot(order.vx, order.vy) > 0.5 && Math.hypot(robot.vx, robot.vy) < 0.35;
    this.pinnedFor = squeezed && stuck ? this.pinnedFor + dt : 0;
  }

  private judge() {
    const { goal, scenario, player } = this;
    const met = meets(goal, player, this.before);
    this.before = { x: player.x, y: player.y };
    this.onTarget = met;
    if (goal.type === "hold" || goal.type === "aim") {
      if (met) this.held += STEP;
    } else {
      this.parked = met ? this.parked + STEP : 0;
      if (met && (goal.type !== "park" || this.parked >= PARKED)) {
        this.reached++;
        this.reachedAt = this.time;
        this.parked = 0;
      }
    }

    if (goal.type === "evade" && this.touching.some(Boolean)) return this.end("touched");
    if (goal.type === "guard" && this.pinnedFor > PIN_FOUL) return this.end("foul");
    if (goal.type === "guard" && this.runnerDone(goal.trips)) return this.end("scored");
    const course = scenario.score === "time" || scenario.score === "cones" || scenario.score === "hits";
    if (course && this.reached >= scenario.goals.length) return this.end("done");
    if (this.time >= scenario.limit) this.end(course ? "late" : "done");
  }

  /** Turns the runner around at each end, and counts the times it got home. */
  private runnerDone(trips: number): boolean {
    const [runner] = this.defenders;
    if (!runner.leaving && inRedZone(runner.robot)) {
      runner.leaving = true;
      runner.lane = -1;
      this.reached++;
    } else if (runner.leaving && outOfRed(runner.robot)) {
      runner.leaving = false;
      runner.lane = -1;
    }
    return this.reached >= trips;
  }

  private end(ending: Ending) {
    this.result = {
      ending, score: ending === "late" ? null : this.score, hits: this.hits, cones: this.conesHit, trace: this.trace,
    };
  }
}
