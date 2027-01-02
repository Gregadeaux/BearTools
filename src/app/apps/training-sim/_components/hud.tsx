"use client";

import { Button } from "@ui-sdk/react/button";
import type { ReactNode } from "react";
import type { Snapshot, Unranked } from "../_game/game";
import { GOAL_TEXT } from "../_lib/goals";
import type { Scenario } from "../_lib/scenarios";
import { isNothing, showScore } from "../_lib/scoring";
import type { Saved } from "../_lib/boards";
import type { Source } from "../_game/controls";
import { RunMap } from "./run-map";

const FEET = 3.28084;
const CHIP = "rounded-ui bg-background/85 px-3 py-1.5";

/** What happens now, over the picture while you drive. */
export function Hud({ scenario, now }: { scenario: Scenario; now: Snapshot }) {
  const { score, goals, limit } = scenario;
  const goal = goals[now.goalNumber];
  const course = score === "time" || score === "cones" || score === "hits";
  const fixed = score === "held" || score === "trips";
  const main = {
    time: now.time.toFixed(1), survive: now.time.toFixed(1), cones: now.time.toFixed(1), hits: now.time.toFixed(1),
    trips: String(now.score.value), held: (now.score.value / 1000).toFixed(1),
  }[score];
  const unit = { time: "s", survive: "s", cones: "s", hits: "s", trips: now.score.value === 1 ? "trip" : "trips", held: "s on target" }[score];
  const extra = {
    time: limit - now.time < 10 ? `${Math.ceil(now.left)} s left` : "", survive: "",
    cones: `${now.score.value} ${now.score.value === 1 ? "cone" : "cones"} hit`,
    hits: `${now.score.value} ${now.score.value === 1 ? "hit" : "hits"} taken`,
    trips: `${Math.ceil(now.left)} s left`, held: `${Math.ceil(now.left)} s left`,
  }[score];
  return (
    <div className="pointer-events-none absolute inset-0 flex flex-col justify-between p-2 text-sm sm:p-3">
      <div className="flex items-start justify-between gap-2">
        <p className={`${CHIP} max-w-[60%]`}>
          {GOAL_TEXT[goal.type]}
          {course && goals.length > 1 ? (
            <span className="text-muted-foreground tabular-nums"> {now.goalNumber + 1} of {goals.length}</span>
          ) : null}
          {goal.type === "guard" ? <span className="text-muted-foreground"> {now.reached} of {goal.trips} trips</span> : null}
        </p>
        <p className={`${CHIP} text-right ${fixed && now.onTarget ? "bg-accent-soft" : ""}`}>
          <span className="text-2xl leading-none font-semibold tabular-nums">{main}</span> {unit}
          {extra ? <span className="block text-muted-foreground tabular-nums">{extra}</span> : null}
        </p>
      </div>
      {now.pinnedFor > 0.5 ? (
        <p className={`${CHIP} self-center font-medium text-destructive tabular-nums`}>
          {goal.type === "guard" ? "You are pinning it. Foul at 3 s:" : "Pinned for"} {now.pinnedFor.toFixed(1)} s
        </p>
      ) : null}
      <p className={`${CHIP} self-start text-muted-foreground tabular-nums`}>
        {(now.speed * FEET).toFixed(0)} ft/s, {now.volts.toFixed(1)} V
      </p>
    </div>
  );
}

const HELP: Record<Source, string> = {
  keyboard: "W A S D drives and ← → turns. Space locks the wheels.",
  gamepad: "Left stick drives, right stick turns, X locks the wheels. Press A to start.",
  touch: "Left half of the picture drives, right half turns.",
};

function Panel({ children }: { children: ReactNode }) {
  return (
    <div className="absolute inset-0 grid place-items-end justify-items-center p-3 sm:p-5">
      <div className="flex max-h-full w-full max-w-lg flex-col items-center gap-3 overflow-y-auto rounded-ui bg-background/95 p-4 text-center">
        {children}
      </div>
    </div>
  );
}

export function ReadyPanel({ scenario, source, touch, onStart }: { scenario: Scenario; source: Source; touch: boolean; onStart: () => void }) {
  return (
    <Panel>
      <p className="font-medium">{GOAL_TEXT[scenario.goals[0].type]}</p>
      <Button data-variant="solid" onClick={onStart}>Start</Button>
      <p className="text-sm text-muted-foreground">{HELP[touch && source === "keyboard" ? "touch" : source]}</p>
    </Panel>
  );
}

export function Countdown({ count }: { count: number }) {
  return (
    <div className="pointer-events-none absolute inset-0 grid place-items-center">
      <p className="grid size-24 place-items-center rounded-full bg-background/85 text-5xl font-semibold tabular-nums">{count}</p>
    </div>
  );
}

export function PausedPanel({ onResume, onRestart }: { onResume: () => void; onRestart: () => void }) {
  return (
    <Panel>
      <p className="text-lg font-medium">Paused</p>
      <p className="text-sm text-muted-foreground">You can finish this run, but it won&apos;t count for the leaderboard.</p>
      <div className="flex gap-2">
        <Button data-variant="solid" onClick={onResume}>Keep driving</Button>
        <Button onClick={onRestart}>Start over</Button>
      </div>
    </Panel>
  );
}

const UNRANKED: Record<Unranked, string> = {
  paused: "Not on the leaderboard, because you paused.",
  slow: "Not on the leaderboard, because this computer couldn't keep up. Close other programs, or make the window smaller.",
};

const ENDINGS = {
  done: "Finished", late: "Out of time", touched: "Tagged", scored: "It got home three times", foul: "Pinning foul",
} as const;

export function DonePanel({ scenario, now, saved, onAgain, onNext }: {
  scenario: Scenario;
  now: Snapshot;
  saved: Saved | "saving" | null;
  onAgain: () => void;
  onNext: () => void;
}) {
  const { result, unranked } = now;
  if (!result) return null;
  const { ending, score, trace } = result;
  let place = "";
  if (!score) place = `You had ${scenario.limit} seconds. Try another way.`;
  else if (isNothing(scenario.score, score)) place = "Nothing for the leaderboard yet.";
  else if (saved === "saving") place = "Saving your run…";
  else if (saved && !saved.ok) place = saved.error;
  else if (saved?.ok) place = saved.best ? `Your best so far. You are number ${saved.rank}.` : `Your best run is still number ${saved.rank}.`;
  else if (unranked) place = UNRANKED[unranked];
  return (
    <Panel>
      <div className="flex w-full items-center gap-4 text-left">
        <RunMap trace={trace} scenario={scenario} className="w-2/5 max-w-44 shrink-0 max-[420px]:hidden" />
        <div className="flex min-w-0 flex-col gap-1" aria-live="polite">
          <p className="text-sm text-muted-foreground">{ENDINGS[ending]}</p>
          {score ? <p className="text-2xl leading-tight font-semibold tabular-nums">{showScore(scenario.score, score)}</p> : null}
          <p className="text-sm">{place}</p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button data-variant="solid" onClick={onAgain}>Try again</Button>
        <Button onClick={onNext}>Next scenario</Button>
      </div>
    </Panel>
  );
}
