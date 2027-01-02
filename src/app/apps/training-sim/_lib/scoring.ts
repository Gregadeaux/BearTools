// How a run is scored and which of two scores is better. The page and the server both use it.

export const SCORING = {
  time: { label: "Fastest time wins", best: "low", unit: "ms" },
  cones: { label: "Fewest cones hit wins, then the fastest time", best: "low", unit: "count" },
  hits: { label: "Fewest hits taken wins, then the fastest time", best: "low", unit: "count" },
  trips: { label: "Most trips wins", best: "high", unit: "count" },
  held: { label: "Most seconds on target wins", best: "high", unit: "ms" },
  survive: { label: "Longest run wins", best: "high", unit: "ms" },
} as const;
export type Scoring = keyof typeof SCORING;

/** Whole numbers, so two scores are either equal or not. */
export type Score = {
  /** What counts: milliseconds for time, held and survive, a number of things for the others. */
  value: number;
  /** Milliseconds on the clock. Decides between equal values. */
  time: number;
};

/** Below zero when `a` is the better score. */
export const compareScores = (scoring: Scoring, a: Score, b: Score) =>
  (SCORING[scoring].best === "low" ? a.value - b.value : b.value - a.value) || a.time - b.time;

/** No trip made or not a moment on target, so there is nothing for the leaderboard either. */
export const isNothing = (scoring: Scoring, { value }: Score) => SCORING[scoring].best === "high" && value === 0;

export const showTime = (milliseconds: number) => `${(milliseconds / 1000).toFixed(2)} s`;
const count = (number: number, one: string, many: string) => `${number} ${number === 1 ? one : many}`;

export function showScore(scoring: Scoring, { value, time }: Score): string {
  if (scoring === "cones") return `${count(value, "cone", "cones")}, ${showTime(time)}`;
  if (scoring === "hits") return `${count(value, "hit", "hits")}, ${showTime(time)}`;
  if (scoring === "trips") return count(value, "trip", "trips");
  return showTime(value);
}

/** Only what counts, for where there is little room. */
export const showBrief = (scoring: Scoring, { value }: Score) =>
  SCORING[scoring].unit === "ms" ? `${(value / 1000).toFixed(1)} s` : String(value);
