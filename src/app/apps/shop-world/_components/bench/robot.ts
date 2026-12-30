import { BASE, BLOCKS, getBlock, SLOT_ORDER, type Block, type BlockSlot } from "../../_lib/blocks";
import type { Build, BuildPart, Shop } from "../../_lib/types";

/** The robot on the bench: at most one block in each place. */
export type Parts = Partial<Record<BlockSlot, string>>;

export function readBuild(build: Build): { parts: Parts; knobs: Record<string, number>; missing: number } {
  const parts: Parts = {};
  const knobs: Record<string, number> = {};
  let missing = 0;
  for (const { block: id, knob } of build.parts) {
    const block = getBlock(id);
    if (!block) missing++;
    else {
      parts[block.slot] = block.id;
      knobs[block.id] = Number.isFinite(knob) ? Math.max(0, Math.min(1, knob)) : block.start;
    }
  }
  return { parts, knobs, missing };
}

export const knobOf = (knobs: Record<string, number>, id: string) => knobs[id] ?? getBlock(id)?.start ?? 0.5;

export const toBuildParts = (parts: Parts, knobs: Record<string, number>): BuildPart[] =>
  SLOT_ORDER.flatMap((slot) => {
    const id = parts[slot];
    return id ? [{ block: id, knob: knobOf(knobs, id) }] : [];
  });

export function sameRobot(build: Build, on: BuildPart[]): boolean {
  const { parts, knobs } = readBuild(build);
  const theirs = toBuildParts(parts, knobs);
  return (
    on.length > 0 && theirs.length === on.length &&
    theirs.every((part, i) => part.block === on[i].block && Math.abs(part.knob - on[i].knob) < 0.006)
  );
}

export function weigh(parts: Parts) {
  const on = Object.values(parts).flatMap((id) => getBlock(id) ?? []);
  return {
    pounds: BASE.pounds + on.reduce((sum, block) => sum + block.pounds, 0),
    motors: BASE.motors + on.reduce((sum, block) => sum + block.motors, 0),
  };
}

/** Builds with the most votes first. */
export const byVotes = (builds: Build[]) => [...builds].sort((a, b) => b.votes.length - a.votes.length || a.at - b.at);

export type ShelfGroup = { name: string; blocks: readonly Block[] };

/** The shelf: this season's blocks under their headings, then the rest. A shop without a season gets everything. */
export function shelfFor({ season }: Shop): { now: ShelfGroup[]; others: ShelfGroup[] } {
  const groups = (blocks: readonly Block[]): ShelfGroup[] => {
    const inOrder = SLOT_ORDER.flatMap((slot) => blocks.filter((block) => block.slot === slot));
    return [...new Set(inOrder.map((block) => block.group))].map((name) => ({
      name,
      blocks: inOrder.filter((block) => block.group === name),
    }));
  };
  const fits = (block: Block) => season === null || block.seasons.includes(season);
  return { now: groups(BLOCKS.filter(fits)), others: groups(BLOCKS.filter((block) => !fits(block))) };
}

const STARTER: Parts = { front: "slide", middle: "disc", rear: "turret" };

/** What is on the bench when you walk in: the team's favorite build, or something to play with. */
export function firstRobot(builds: Build[]): { parts: Parts; knobs: Record<string, number> } {
  const best = byVotes(builds).find((build) => !build.hidden && Object.keys(readBuild(build).parts).length > 0);
  return best ? readBuild(best) : { parts: STARTER, knobs: {} };
}
