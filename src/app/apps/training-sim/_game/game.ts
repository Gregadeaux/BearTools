// Runs the simulator in the browser: reads the controls, moves the clock, turns the head and draws.
import type { StationId } from "../_lib/field";
import { Head, type Look } from "../_lib/head";
import type { Level, Scenario } from "../_lib/scenarios";
import type { Score } from "../_lib/scoring";
import { Sim, type Result } from "../_lib/sim";
import { Stage } from "../_three/stage";
import { Controls, type Action, type Source, type Thumb } from "./controls";

export type Setup = {
  scenario: Scenario;
  level: Level;
  station: StationId;
  zoom: number;
  steady: boolean;
  swap: boolean;
};

export type Phase = "ready" | "countdown" | "running" | "paused" | "done";
/** Why a run doesn't count: a pause to think, or a computer that couldn't keep up. */
export type Unranked = "paused" | "slow";

/** What the page shows around the picture. */
export type Snapshot = {
  phase: Phase;
  /** Counts down to the start. */
  count: number;
  /** Seconds since the start, and until the run ends by itself. */
  time: number;
  left: number;
  score: Score;
  /** How many goals are reached, and the number of the current one. */
  reached: number;
  goalNumber: number;
  onTarget: boolean;
  pinnedFor: number;
  /** m/s and volts. */
  speed: number;
  volts: number;
  source: Source;
  result: Result | null;
  unranked: Unranked | null;
};

export type Finish = { scenario: Scenario; level: Level; result: Result; unranked: Unranked | null };

/** Milliseconds: one count, the longest jump in time a picture may make, and how much may get lost in a fair run. */
const COUNT = 450;
const LONGEST = 100;
const FAIR = 300;
/** Between pictures while nothing moves, and between updates of the page. */
const REST = 100;
const REPORT = 100;
/** Draw less when this many pictures take longer than this on average. */
const SLOW = { pictures: 40, milliseconds: 27 };

export class Game {
  private readonly stage: Stage;
  private readonly controls: Controls;
  private readonly resizer: ResizeObserver;
  private readonly listeners = new Set<() => void>();
  private sim: Sim;
  private head: Head;
  private phase: Phase = "ready";
  private counting = 0;
  /** Time that passed on the wall but not yet in the simulator, and time that never will. */
  private owed = 0;
  private lost = 0;
  private wasPaused = false;
  private last = performance.now();
  private reported = 0;
  private pace = { pictures: 0, milliseconds: 0 };
  private frame = 0;
  private snapshot: Snapshot;

  /** Throws when the browser can't show 3D. */
  constructor(
    private readonly canvas: HTMLCanvasElement,
    area: HTMLElement,
    private setup: Setup,
    private readonly onDone: (finish: Finish) => void,
  ) {
    this.stage = new Stage(canvas);
    this.fit();
    this.controls = new Controls(area, this.act);
    this.controls.swap = setup.swap;
    this.sim = this.makeSim();
    this.head = this.makeHead();
    this.snapshot = this.look();
    this.resizer = new ResizeObserver(() => {
      this.fit();
      this.draw(0);
    });
    this.resizer.observe(canvas);
    document.addEventListener("visibilitychange", this.hide);
    this.frame = requestAnimationFrame(this.tick);
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    document.removeEventListener("visibilitychange", this.hide);
    this.resizer.disconnect();
    this.controls.dispose();
    this.stage.dispose();
    this.listeners.clear();
  }

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readonly getSnapshot = () => this.snapshot;
  readonly setThumb = (side: "left" | "right", thumb: Thumb) => this.controls.setThumb(side, thumb);

  /** Another scenario, level or robot starts over. The rest may change while driving. */
  configure(setup: Setup) {
    const before = this.setup;
    this.setup = setup;
    this.controls.swap = setup.swap;
    if (before.scenario !== setup.scenario || before.level !== setup.level) this.reset("ready");
    else if (before.station !== setup.station) this.head = this.makeHead();
    this.report();
  }

  readonly act = (action: Action) => {
    const { phase } = this;
    if (action === "restart") {
      if (phase !== "ready") this.reset("countdown");
    } else if (phase === "ready" || phase === "done") {
      // A pause button starts a run too, because that is what Start on a gamepad looks like. Escape and P don't end up here.
      if (action === "go" || this.controls.source === "gamepad") this.reset("countdown");
    } else if (phase === "paused") {
      this.phase = "running";
    } else if (action === "pause" && phase === "running") {
      this.pause();
    }
    this.report();
  };

  private pause() {
    this.phase = "paused";
    this.wasPaused = true;
  }

  private readonly hide = () => {
    if (document.hidden && this.phase === "countdown") this.reset("ready");
    if (document.hidden && this.phase === "running") this.pause();
    this.report();
  };

  private reset(phase: "ready" | "countdown") {
    this.sim = this.makeSim();
    this.head = this.makeHead();
    this.phase = phase;
    this.counting = 3 * COUNT;
    this.owed = this.lost = 0;
    this.wasPaused = false;
    if (phase !== "countdown") return;
    // From here on the keys drive, instead of whatever had the focus.
    this.canvas.focus({ preventScroll: true });
    this.canvas.scrollIntoView({ block: "nearest", behavior: this.setup.steady ? "auto" : "smooth" });
  }

  private makeSim() {
    const { scenario, level } = this.setup;
    return new Sim({ scenario, level, seed: Math.floor(Math.random() * 2 ** 31) });
  }

  private makeHead() {
    const { player, defenders, goal } = this.sim;
    return new Head(this.setup.station, player, defenders.map(({ robot }) => robot), goal, this.eyes());
  }

  private eyes(): Look {
    const { steady, zoom } = this.setup;
    return { steady, zoom, aspect: this.stage.aspect };
  }

  private fit() {
    const { clientWidth, clientHeight } = this.canvas;
    if (clientWidth > 0 && clientHeight > 0) this.stage.resize(clientWidth, clientHeight);
  }

  private readonly tick = (now: number) => {
    this.frame = requestAnimationFrame(this.tick);
    const passed = Math.max(0, now - this.last);
    const moving = this.phase === "countdown" || this.phase === "running";
    // Always read, or a button press could go unnoticed.
    const sticks = this.controls.read(moving ? passed / 1000 : 0);
    if (!moving && passed < REST) return;
    this.last = now;

    if (this.phase === "countdown") {
      this.counting -= Math.min(passed, LONGEST);
      if (this.counting <= 0) this.phase = "running";
    } else if (this.phase === "running") {
      this.watchPace(passed);
      this.owed += Math.min(passed, LONGEST);
      this.lost += Math.max(0, passed - LONGEST);
      const whole = Math.floor(this.owed);
      this.owed -= whole;
      this.sim.advance(whole, sticks);
      if (this.sim.result) this.finish(this.sim.result);
    }
    this.draw(Math.min(passed, LONGEST) / 1000);
    if (now - this.reported >= REPORT) {
      this.reported = now;
      this.report();
    }
  };

  private watchPace(passed: number) {
    const { pace } = this;
    pace.pictures++;
    pace.milliseconds += passed;
    if (pace.pictures < SLOW.pictures) return;
    if (pace.milliseconds / pace.pictures > SLOW.milliseconds) this.stage.simplify();
    this.pace = { pictures: 0, milliseconds: 0 };
  }

  private draw(seconds: number) {
    const { player, defenders, goal } = this.sim;
    this.stage.draw(this.sim, this.head.update(seconds, player, defenders.map(({ robot }) => robot), goal, this.eyes()));
  }

  private finish(result: Result) {
    const { scenario, level } = this.setup;
    this.phase = "done";
    this.report();
    this.onDone({ scenario, level, result, unranked: this.unranked });
  }

  private get unranked(): Unranked | null {
    if (this.wasPaused) return "paused";
    return this.lost > FAIR ? "slow" : null;
  }

  private look(): Snapshot {
    const { sim, phase, counting } = this;
    const { player } = sim;
    return {
      phase, count: Math.ceil(counting / COUNT), time: sim.time, left: Math.max(0, sim.scenario.limit - sim.time),
      score: sim.score, reached: sim.reached, goalNumber: sim.goalNumber, onTarget: sim.onTarget, pinnedFor: sim.pinnedFor,
      speed: Math.hypot(player.vx, player.vy), volts: player.volts, source: this.controls.source, result: sim.result,
      unranked: this.unranked,
    };
  }

  private report() {
    this.snapshot = this.look();
    for (const listener of this.listeners) listener();
  }
}
