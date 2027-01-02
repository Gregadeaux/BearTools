// Everything there is to practice. You are always blue, so home is at your end of the field.
// Changed a scenario, a defender or the robot? Raise SCORE_VERSION, and every leaderboard starts fresh.
import { around, garage, join, needle, pass, slalom, type Course } from "./courses";
import { BARRIER, FIELD, LANES } from "./field";
import type { Goal } from "./goals";
import { DEGREE, type Vec } from "./math";
import type { Scoring } from "./scoring";

/** Scores from different versions can't be compared, so a leaderboard only shows the current one. */
export const SCORE_VERSION = 1;

export const STRATEGIES = {
  shadow: { label: "Shadow", hint: "Stays between you and where you are going." },
  ram: { label: "Rammer", hint: "Aims at where you will be and hits at full speed." },
  pin: { label: "Pinner", hint: "Squeezes you against a wall, and lets go just before a pinning foul." },
  gate: { label: "Gatekeeper", hint: "Waits at the gaps and slides to the one you pick." },
  chase: { label: "Chaser", hint: "Follows you and pushes a back corner to spin you." },
  bully: { label: "Bully", hint: "Shoves you out of your spot, backs off and comes again." },
  hunt: { label: "Hunter", hint: "Cuts you off and only wants to touch you." },
  mixed: { label: "Unpredictable", hint: "Switches between plays at random." },
  smart: { label: "Strategist", hint: "Reads the situation and picks the play that hurts you most." },
  run: { label: "Runner", hint: "Looks for a way past you and changes its mind when you close it." },
} as const;
export type Strategy = keyof typeof STRATEGIES;

/** How clever a defender is. `plants`, `covers` and `slides` are things it knows how to do, the rest is how well it drives. */
export const LEVELS = {
  rookie: {
    label: "Rookie", hint: "Reacts late, drives slower and goes where you are now.",
    reaction: 0.38, speed: 0.6, lead: 0.25, wobble: 0.35, plants: false, covers: false, slides: false,
  },
  solid: {
    label: "Solid", hint: "Leads you a little, and locks its wheels when you push straight into it.",
    reaction: 0.25, speed: 0.8, lead: 0.7, wobble: 0.15, plants: true, covers: false, slides: false,
  },
  elite: {
    label: "Elite", hint: "Full speed. Goes where you will be and slides along with you, and one fake isn't enough.",
    reaction: 0.15, speed: 1, lead: 1, wobble: 0.04, plants: true, covers: true, slides: true,
  },
} as const;
export type Level = keyof typeof LEVELS;
/** What a leaderboard is for. Scenarios without other robots have just one. */
export type Board = Level | "solo";

export const GROUPS = {
  cones: "Cone courses",
  past: "Get past them",
  ground: "Stand your ground",
  long: "Long runs",
} as const;

type Start = Vec & { heading: number };
export type Scenario = {
  id: string;
  group: keyof typeof GROUPS;
  name: string;
  brief: string;
  tip: string;
  score: Scoring;
  /** Seconds. For trips, held and survive this is how long a run lasts at most. */
  limit: number;
  start: Start;
  defenders: (Start & { strategy: Strategy })[];
  cones: Vec[];
  /** Done one after the other. For trips, over and over. */
  goals: Goal[];
};

const { width: W } = FIELD;
const MID = W / 2;
const [rightTrench, rightBump, leftBump, leftTrench] = LANES;
const facing = (x: number, y: number, degrees: number): Start => ({ x, y, heading: degrees * DEGREE });
const row = (x: number, ...ys: number[]): Vec[] => ys.map((y) => ({ x, y }));

const homeSlalom = slalom(row(2.7, 6.45, 4.75, 3.05, 1.35), 1.35);
const deepSlalom = slalom([6.8, 8.6, 10.4].map((x) => ({ x, y: 5.9 })));
const blindSlalom = slalom(row(6.7, 1.5, 3.2, 4.9, 6.6), 1.4);

const [eightA, eightB]: Vec[] = [{ x: 6.9, y: 6 }, { x: 9.7, y: 6 }];
const eight = [...around(eightA, [90, 180, 270], 1), ...around(eightB, [90, 0, 270], -1)];

const needles = join(
  needle(7.1, 6.9, 0), needle(9, 5.9, -45), needle(10.2, 4.1, -90),
  needle(9, 2.2, -135), needle(7.3, 1.5, 180), needle(5.9, rightBump.y, 180),
);

const valet = join(
  garage(2.3, 6.5, 90), garage(2.3, 1.5, 180), garage(6.7, 1.6, -45), garage(9.9, 3.4, 90), garage(7.4, 6.5, 0),
);

const middleCone: Vec = { x: 8, y: MID };
const homeCone: Vec = { x: 2.1, y: 2.1 };
const along = { x: 1, y: 0 };
const back = { x: -1, y: 0 };
const trenchGate = (lane: typeof rightTrench, x: number, travel: Vec) =>
  pass({ x, y: lane.y - lane.half }, { x: 0, y: 1 }, travel, lane.half * 2);
const trenchRun: Course = {
  cones: [
    middleCone, homeCone, { x: 3, y: 1.45 }, { x: 6.3, y: 1.45 }, { x: 3, y: W - 1.45 }, { x: 6.3, y: W - 1.45 },
  ],
  goals: [
    trenchGate(leftTrench, 5.6, along), pass(middleCone, along, { x: 0, y: -1 }), trenchGate(rightTrench, 5.6, back),
    trenchGate(rightTrench, 3.6, back), pass(homeCone, back, { x: 0, y: 1 }, 1.4),
    trenchGate(rightTrench, 5.6, along), pass(middleCone, along, { x: 0, y: 1 }), trenchGate(leftTrench, 5.6, back),
    { type: "home" },
  ],
};

const pressure = join(needle(7.2, 6.4, 0, 1.9), needle(9.7, 5, -90, 1.9), needle(8, 2.6, 180, 1.9));
const spots: Goal[] = [[7.2, 1.2], [10.5, 6.7], [6.3, 6.9], [10.5, 1.3], [8.3, MID], [6.2, 2.5]].map(
  ([x, y]) => ({ type: "spot", x, y, radius: 0.6 }),
);

const none = { defenders: [], cones: [] };

export const SCENARIOS: Scenario[] = [
  {
    id: "home-slalom", group: "cones", name: "Slalom", score: "cones", limit: 60,
    brief: "Weave through four cones right in front of you, around the last one, and back.",
    tip: "Keep the robot square to the field and only move the left stick at first.",
    ...homeSlalom, start: facing(2.7, 7.55, 0), defenders: [],
  },
  {
    id: "deep-slalom", group: "cones", name: "Deep slalom", score: "cones", limit: 60,
    brief: "The same weave, but the cones stand in a line away from you, where distance is hard to judge.",
    tip: "Watch the shadow under the bumper, not the robot, to see how close you are.",
    ...deepSlalom, start: facing(5.75, 5.2, 0), defenders: [],
  },
  {
    id: "blind-slalom", group: "cones", name: "Behind the hub", score: "cones", limit: 75,
    brief: "Weave through cones that your own hub hides from you.",
    tip: "Your head leans to the side you drive to. Slow down until you can see the gap.",
    ...blindSlalom, start: facing(6.7, 0.5, 0), defenders: [],
  },
  {
    id: "figure-eight", group: "cones", name: "Figure eights", score: "cones", limit: 75,
    brief: "Two laps around two cones, turning left around one and right around the other.",
    tip: "Let go of the stick a little before each turn. The robot needs room to slow down.",
    cones: [eightA, eightB], goals: [...eight, ...eight], start: facing(8.3, 4.9, 0), defenders: [],
  },
  {
    id: "needles", group: "cones", name: "Thread the needles", score: "cones", limit: 75,
    brief: "Six narrow gates at different angles. The robot only fits when it is square to the gate.",
    tip: "Start turning for the next gate as soon as you leave this one.",
    ...needles, start: facing(5.75, 6.9, 0), defenders: [],
  },
  {
    id: "trench-run", group: "cones", name: "Trench run", score: "cones", limit: 75,
    brief: "Out through one trench, around the cone, home through the other. Then the same way back.",
    tip: "Line up before the trench. Touching its side costs more time than slowing down.",
    ...trenchRun, start: facing(2.6, leftTrench.y, 0), defenders: [],
  },
  {
    id: "valet", group: "cones", name: "Valet parking", score: "cones", limit: 90,
    brief: "Park in five boxes. The front has to end up at the arrow, and the robot has to stand still.",
    tip: "Turn on the way there, not once you are in the box.",
    ...valet, start: facing(2.6, 4.7, 0), defenders: [],
  },
  {
    id: "locked-on", group: "cones", name: "Locked on", score: "held", limit: 30,
    brief: "Drive around your hub with the front pointed at it, as if you shoot on the move. Every second on target counts.",
    tip: "Go back and forth in a wide arc. Both sticks move the whole time.",
    ...none, goals: [{ type: "aim" }], start: facing(6.7, 5.76, -140),
  },
  {
    id: "get-home", group: "past", name: "Get home", score: "time", limit: 30,
    brief: "You are at midfield. One robot stands between you and your zone.",
    tip: "Sell one gap, then cut to the other once the defender commits.",
    cones: [], goals: [{ type: "home" }], start: facing(9.8, 6.1, 0),
    defenders: [{ ...facing(7.1, 5.3, 0), strategy: "shadow" }],
  },
  {
    id: "gatekeeper", group: "past", name: "Gatekeeper", score: "time", limit: 30,
    brief: "The defender waits at the gaps next to your hub and slides to the one you pick.",
    tip: "It reacts late. Change your mind faster than it can.",
    cones: [], goals: [{ type: "home" }], start: facing(10.5, leftBump.y, 0),
    defenders: [{ ...facing(BARRIER.far + 0.9, leftBump.y, 0), strategy: "gate" }],
  },
  {
    id: "break-out", group: "past", name: "Break out", score: "time", limit: 30,
    brief: "Leave your own zone while a defender camps at the gaps.",
    tip: "You are close to the wall here, so use the good view to time your move.",
    cones: [], goals: [{ type: "out" }], start: facing(1.9, leftBump.y, 0),
    defenders: [{ ...facing(3.4, leftBump.y, 180), strategy: "gate" }],
  },
  {
    id: "t-bone", group: "past", name: "T-bone alley", score: "time", limit: 30,
    brief: "Cross the middle to the circle in the far corner, then go home, while a defender lines up full-speed hits.",
    tip: "Change speed just before the hit, or take it on a corner and roll off.",
    cones: [], goals: [{ type: "spot", x: 10.6, y: 0.9, radius: 0.6 }, { type: "home" }], start: facing(6.2, leftTrench.y - 0.2, 0),
    defenders: [{ ...facing(8.6, 2.5, 90), strategy: "ram" }],
  },
  {
    id: "off-the-wall", group: "past", name: "Off the wall", score: "time", limit: 30,
    brief: "You start squeezed against the guardrail. Break out and get home.",
    tip: "Pushing straight back rarely works. Slide along the wall and turn while you do it.",
    cones: [], goals: [{ type: "home" }], start: facing(8.6, W - 0.46, 0),
    defenders: [{ ...facing(7.85, W - 1.22, 45), strategy: "pin" }],
  },
  {
    id: "blind-side", group: "past", name: "Blind side", score: "time", limit: 30,
    brief: "You start behind your hub, where you can hardly see the robot, with a defender next to it.",
    tip: "Give your head a moment to lean out, and drive toward the side you lean to.",
    cones: [], goals: [{ type: "home" }], start: facing(8, 3.3, 0),
    defenders: [{ ...facing(6.3, MID, 180), strategy: "shadow" }],
  },
  {
    id: "tail", group: "past", name: "Shake the tail", score: "time", limit: 60,
    brief: "Get home, out and home again with a robot on your back bumper.",
    tip: "It pushes one back corner. Turn with the push and it slides past.",
    cones: [], goals: [{ type: "home" }, { type: "out" }, { type: "home" }], start: facing(10.2, 6.2, 180),
    defenders: [{ ...facing(10.7, 5, 180), strategy: "chase" }],
  },
  {
    id: "two-on-one", group: "past", name: "Two on one", score: "time", limit: 40,
    brief: "One blocks the way while the other hits you.",
    tip: "Make them get in each other's way.",
    cones: [], goals: [{ type: "home" }], start: facing(10.8, 5, 0),
    defenders: [
      { ...facing(7, 4.9, 0), strategy: "shadow" },
      { ...facing(10, 7, -90), strategy: "ram" },
    ],
  },
  {
    id: "strategist", group: "past", name: "The strategist", score: "time", limit: 60,
    brief: "Home, out and home again. This defender blocks, pins, rams or chases, whatever fits the moment.",
    tip: "Keep away from walls. Near one it will pin you.",
    cones: [], goals: [{ type: "home" }, { type: "out" }, { type: "home" }], start: facing(10, 5.2, 0),
    defenders: [{ ...facing(7.2, 4.9, 0), strategy: "smart" }],
  },
  {
    id: "gauntlet", group: "past", name: "The gauntlet", score: "time", limit: 60,
    brief: "From the far end to your zone, past three defenders with three different plans.",
    tip: "Beat them one at a time. The first one is the farthest from you, so take it slow.",
    cones: [], goals: [{ type: "home" }], start: facing(14.9, 6.1, 180),
    defenders: [
      { ...facing(10.6, 5.5, 0), strategy: "shadow" },
      { ...facing(8.3, 1.5, 90), strategy: "ram" },
      { ...facing(BARRIER.far + 0.6, rightBump.y, 0), strategy: "gate" },
    ],
  },
  {
    id: "hold-spot", group: "ground", name: "Hold your spot", score: "held", limit: 25,
    brief: "Stay in the circle as if you were shooting, while a robot shoves you. Every second inside counts.",
    tip: "Lock the wheels in an X when the hit comes, then drive back into the circle.",
    cones: [], goals: [{ type: "hold", x: 2.6, y: 5.8, radius: 0.5 }], start: facing(2.6, 5.8, 0),
    defenders: [{ ...facing(6.4, leftBump.y, 180), strategy: "bully" }],
  },
  {
    id: "circles", group: "ground", name: "Six circles", score: "hits", limit: 60,
    brief: "Drive to six circles in order while a robot tries to hit you. Every hit counts against you.",
    tip: "It can't turn on the spot at full speed either. Let it miss, then go.",
    cones: [], goals: spots, start: facing(5.8, 4.8, 0),
    defenders: [{ ...facing(9.8, 3.2, 180), strategy: "ram" }],
  },
  {
    id: "tag", group: "ground", name: "Tag", score: "survive", limit: 60,
    brief: "Stay away from the red robot for as long as you can. One touch and the run is over.",
    tip: "Keep the hub between you. In the open it always catches up.",
    cones: [], goals: [{ type: "evade" }], start: facing(6.2, 7, 0),
    defenders: [{ ...facing(10.6, 1.2, 180), strategy: "hunt" }],
  },
  {
    id: "cones-under-fire", group: "ground", name: "Cones under fire", score: "cones", limit: 75,
    brief: "Two laps through three gates with a robot pushing you around. Cones you are pushed into count too.",
    tip: "Don't enter a gate with the defender next to you. Shake it off first.",
    cones: pressure.cones, goals: [...pressure.goals, ...pressure.goals], start: facing(5.8, 5.6, 0),
    defenders: [{ ...facing(10.6, 1.6, 180), strategy: "chase" }],
  },
  {
    id: "play-defense", group: "ground", name: "Play defense", score: "survive", limit: 90,
    brief: "Now you are the defender. The red robot needs three trips to its zone at the far end. Make them take as long as you can.",
    tip: "Stay between it and the gaps. Pinning it against something for 3 seconds is a foul and ends the run.",
    cones: [], goals: [{ type: "guard", trips: 3 }], start: facing(10.2, 4.9, 180),
    defenders: [{ ...facing(6.6, 5.4, 0), strategy: "run" }],
  },
  {
    id: "full-cycles", group: "long", name: "Full cycles", score: "trips", limit: 60,
    brief: "As many trips as you can between your zone and midfield, against a defender that keeps changing its mind.",
    tip: "Watch what it is doing now, not what it did last time.",
    cones: [], goals: [{ type: "home" }, { type: "out" }], start: facing(9.5, leftBump.y, 0),
    defenders: [{ ...facing(7, rightBump.y, 0), strategy: "mixed" }],
  },
  {
    id: "rush-hour", group: "long", name: "Rush hour", score: "trips", limit: 60,
    brief: "Trips between your zone and midfield again, with two robots in the way: one at the gaps, one on your tail.",
    tip: "Both can't cover both sides of the hub. Use the side they just left.",
    cones: [], goals: [{ type: "home" }, { type: "out" }], start: facing(9.5, leftBump.y, 0),
    defenders: [
      { ...facing(6.4, rightBump.y, 0), strategy: "gate" },
      { ...facing(10.8, 1.6, 180), strategy: "chase" },
    ],
  },
];

export const findScenario = (id: string) => SCENARIOS.find((scenario) => scenario.id === id);
/** Each level has its own leaderboard. Without a defender there is only one. */
export const boardOf = ({ defenders }: Scenario, level: Level): Board => (defenders.length > 0 ? level : "solo");
export const boardsFor = ({ defenders }: Scenario): Board[] =>
  defenders.length > 0 ? (Object.keys(LEVELS) as Level[]) : ["solo"];
