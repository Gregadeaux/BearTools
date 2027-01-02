import "server-only";

import { eq } from "drizzle-orm";
import { getMember } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { trainingSimRuns as runs } from "../_db/schema";
import { boardKey, type Boards } from "../_lib/boards";
import { boardsFor, SCENARIOS, SCORE_VERSION } from "../_lib/scenarios";
import { compareScores } from "../_lib/scoring";

const SHOWN = 10;

/** Every leaderboard, as the person who asks may see it: names, but no member ids. */
export async function loadBoards(): Promise<Boards> {
  const db = await getDb();
  const [me, all] = await Promise.all([
    getMember(),
    db.select().from(runs).where(eq(runs.version, SCORE_VERSION)).orderBy(runs.createdAt, runs.id),
  ]);
  const boards: Boards = {};
  for (const scenario of SCENARIOS) {
    for (const board of boardsFor(scenario)) {
      const ranked = all
        .filter((run) => run.scenario === scenario.id && run.board === board)
        .toSorted((a, b) => compareScores(scenario.score, a, b))
        .map(({ name, value, time, memberId }, i) => ({ rank: i + 1, name, value, time, mine: memberId === me?.id }));
      if (ranked.length === 0) continue;
      const entries = ranked.filter(({ rank, mine }) => rank <= SHOWN || mine);
      boards[boardKey(scenario.id, board)] = { entries, count: ranked.length };
    }
  }
  return boards;
}
