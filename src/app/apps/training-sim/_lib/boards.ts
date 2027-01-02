// What the leaderboards look like to the browser.
import type { Board, Scenario } from "./scenarios";
import type { Score } from "./scoring";

export type Entry = Score & { rank: number; name: string; mine: boolean };
/** The best few, and your own best if it is further down. */
export type Ranking = { entries: Entry[]; count: number };
export type Boards = Partial<Record<string, Ranking>>;
export const boardKey = (scenario: string, board: Board) => `${scenario}/${board}`;

/** A finished run on its way to the server. */
export type Run = Score & { scenario: string; board: Board; version: number };
export type Saved = { ok: true; rank: number; best: boolean } | { ok: false; error: string };

/** More hits than anyone can take in a minute. */
const MOST_HITS = 300;

/** The browser works out the score, so the server can only tell whether it is possible at all. */
export function isPossible({ score, limit, cones }: Scenario, { value, time }: Score): boolean {
  const end = limit * 1000;
  if (!Number.isInteger(value) || !Number.isInteger(time) || time < 500 || time > end) return false;
  switch (score) {
    case "time":
    case "survive": return value === time;
    case "cones": return value >= 0 && value <= cones.length;
    case "hits": return value >= 0 && value <= MOST_HITS;
    case "trips": return value >= 1 && value <= limit;
    case "held": return value >= 1 && value <= end && time === end;
  }
}
