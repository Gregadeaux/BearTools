"use server";

import { and, eq, gt, lt, or } from "drizzle-orm";
import { refresh } from "next/cache";
import { getMember, requireMember } from "@/lib/auth/server";
import { getDb } from "@/lib/db/client";
import { trainingSimRuns as runs } from "./_db/schema";
import { isPossible, type Run, type Saved } from "./_lib/boards";
import { boardsFor, findScenario, SCORE_VERSION } from "./_lib/scenarios";
import { compareScores, SCORING } from "./_lib/scoring";

const fail = (error: string): Saved => ({ ok: false, error });

/** Puts a run on the leaderboard if it is the best one of the person who drove it. */
export async function saveRun(run: Run): Promise<Saved> {
  await requireMember();
  const me = await getMember();
  if (!me) return fail("Your account could not be checked, so this run wasn't saved.");
  // Any member can call this with any data.
  const { version, value, time } = run;
  if (version !== SCORE_VERSION) return fail("The simulator changed since you opened this page. Reload it to get on the leaderboard.");
  const scenario = findScenario(String(run.scenario));
  const board = scenario && boardsFor(scenario).find((one) => one === run.board);
  if (!scenario || !board || !isPossible(scenario, run)) return fail("That score can't be right, so it wasn't saved.");

  const db = await getDb();
  const here = and(eq(runs.version, version), eq(runs.scenario, scenario.id), eq(runs.board, board));
  const worse = SCORING[scenario.score].best === "low" ? gt(runs.value, value) : lt(runs.value, value);
  await db
    .insert(runs)
    .values({ memberId: me.id, name: me.name, scenario: scenario.id, board, version, value, time })
    .onConflictDoUpdate({
      target: [runs.version, runs.scenario, runs.board, runs.memberId],
      set: { name: me.name, value, time, createdAt: new Date() },
      setWhere: or(worse, and(eq(runs.value, value), gt(runs.time, time))),
    });

  const all = await db.select().from(runs).where(here);
  const mine = all.find((one) => one.memberId === me.id);
  refresh();
  if (!mine) return fail("That did not save. Try again in a moment.");
  const ahead = all.filter((one) => compareScores(scenario.score, one, mine) < 0).length;
  return { ok: true, rank: ahead + 1, best: mine.value === value && mine.time === time };
}
