import { Card } from "@/components/card";
import type { Ranking } from "../_lib/boards";
import { LEVELS, type Board, type Scenario } from "../_lib/scenarios";
import { SCORING, showScore } from "../_lib/scoring";

export function BoardCard({ scenario, board, ranking }: { scenario: Scenario; board: Board; ranking: Ranking | undefined }) {
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <h3 className="text-lg font-medium">Leaderboard</h3>
        <p className="text-sm text-muted-foreground">
          {scenario.name}{board === "solo" ? "" : `, ${LEVELS[board].label.toLowerCase()} defense`}. {SCORING[scenario.score].label}.
        </p>
      </div>
      {ranking ? (
        <ol className="flex flex-col text-sm">
          {ranking.entries.map((entry) => (
            <li
              key={entry.rank}
              className={`grid grid-cols-[1.75rem_minmax(0,1fr)_auto] gap-2 rounded-ui px-2 py-1.5 ${entry.mine ? "bg-accent-soft font-medium" : ""}`}
            >
              <span className="text-muted-foreground tabular-nums">{entry.rank}</span>
              <span className="truncate">{entry.name}{entry.mine ? " (you)" : ""}</span>
              <span className="tabular-nums">{showScore(scenario.score, entry)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm">Nobody has a score here yet. Yours can be the first.</p>
      )}
    </Card>
  );
}
