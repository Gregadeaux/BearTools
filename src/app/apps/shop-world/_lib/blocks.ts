// The blocks of the snap bench, as plain facts. No three.js in here: the server uses this file too.
// The models are in _three/blocks/, one file per block. To add a block, see BLOCKS.md.

/** The four places on the robot a block can snap into. One block per place. */
export const BLOCK_SLOTS = {
  front: { name: "Front", tint: "#cee5ff" },
  middle: { name: "Middle", tint: "#c7e9d9" },
  rear: { name: "Rear", tint: "#ffd4c4" },
  sides: { name: "Sides", tint: "#ddd5ff" },
} as const;
export type BlockSlot = keyof typeof BLOCK_SLOTS;
export const SLOT_ORDER: readonly BlockSlot[] = ["front", "middle", "rear", "sides"];

export type Block = {
  /** Saved in people's builds and cards. Never change or reuse one. */
  id: string;
  name: string;
  /** The heading it goes under on the shelf. */
  group: string;
  slot: BlockSlot;
  /** The FRC seasons it makes sense in. */
  seasons: readonly number[];
  /** The one thing people can change, and what it means at 0 and at 1. */
  knob: string;
  ends: readonly [low: string, high: string];
  /** Where the slider starts, 0 to 1. */
  start: number;
  /** ROUGH GUESS, not measured, and shown as one. It only makes builds comparable. */
  pounds: number;
  /** ROUGH GUESS, not measured, and shown as one. */
  motors: number;
  /** It lines the balls up and hands them on one at a time. */
  sendsSingle?: true;
  /** It jams unless the balls come one at a time. */
  needsSingle?: true;
};

const LIST = [
  { id: "slide", name: "Sliding intake", group: "Intake", slot: "front", seasons: [2026], knob: "Reach", ends: ["Tucked in", "All the way out"], start: 1, pounds: 14, motors: 3 },
  { id: "flip", name: "Flip-down intake", group: "Intake", slot: "front", seasons: [2026], knob: "Angle", ends: ["Folded up", "On the floor"], start: 1, pounds: 11, motors: 2 },
  { id: "disc", name: "Disc indexer", group: "Indexer", slot: "middle", seasons: [2026], knob: "Disc speed", ends: ["Slow", "Fast"], start: 0.5, pounds: 13, motors: 3, sendsSingle: true },
  { id: "belt", name: "Belt floor", group: "Indexer", slot: "middle", seasons: [2026], knob: "Belt speed", ends: ["Slow", "Fast"], start: 0.5, pounds: 10, motors: 2 },
  { id: "drum", name: "Drum shooter", group: "Shooter", slot: "rear", seasons: [2026], knob: "Hood angle", ends: ["Flat shot", "High shot"], start: 0.5, pounds: 19, motors: 5 },
  { id: "turret", name: "Turret shooter", group: "Shooter", slot: "rear", seasons: [2026], knob: "Aim", ends: ["Left", "Right"], start: 0.5, pounds: 17, motors: 4, needsSingle: true },
  { id: "climb", name: "Hook climber", group: "Climber", slot: "sides", seasons: [2026], knob: "Height", ends: ["Down", "Up"], start: 0.25, pounds: 15, motors: 2 },
] as const satisfies readonly Block[];

export type BlockId = (typeof LIST)[number]["id"];
export const BLOCKS: readonly (Block & { id: BlockId })[] = LIST;

/** The robot base: frame, wheels, bumpers and battery. ROUGH GUESS, like the blocks. */
export const BASE = { pounds: 52, motors: 8 } as const;

const byId = new Map<string, Block & { id: BlockId }>(BLOCKS.map((block) => [block.id, block]));

/** Undefined for a block that no longer exists, which old builds and cards can still name. */
export const getBlock = (id: string | null) => (id === null ? undefined : byId.get(id));
