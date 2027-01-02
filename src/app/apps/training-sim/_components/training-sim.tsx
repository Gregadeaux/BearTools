"use client";

import { startTransition, useMemo, useState } from "react";
import { saveRun } from "../_actions";
import type { Finish, Setup } from "../_game/game";
import { boardKey, type Boards, type Saved } from "../_lib/boards";
import {
  boardOf, findScenario, LEVELS, SCENARIOS, SCORE_VERSION, STRATEGIES, type Level, type Scenario,
} from "../_lib/scenarios";
import { isNothing, showBrief } from "../_lib/scoring";
import { saveSettings, useSettings } from "../_lib/settings";
import { BoardCard } from "./board-card";
import { Choice } from "./choice";
import { ScenarioList, ScenarioSelect } from "./scenario-picker";
import { SettingsCard } from "./settings-card";
import { StageView } from "./stage-view";
import { useMedia } from "./use-media";

const LEVEL_OPTIONS = (Object.keys(LEVELS) as Level[]).map((value) => ({ value, label: LEVELS[value].label }));

export function TrainingSim({ boards }: { boards: Boards }) {
  const settings = useSettings();
  const calm = useMedia("(prefers-reduced-motion: reduce)");
  const [saved, setSaved] = useState<Saved | "saving" | null>(null);

  const scenario = findScenario(settings.scenario) ?? SCENARIOS[0];
  const { level, station, zoom, swap } = settings;
  const steady = settings.steady ?? calm;
  const solo = scenario.defenders.length === 0;
  const setup = useMemo<Setup>(
    () => ({ scenario, level, station, zoom, steady, swap }),
    [scenario, level, station, zoom, steady, swap],
  );

  function ownBest(one: Scenario) {
    const mine = boards[boardKey(one.id, boardOf(one, level))]?.entries.find((entry) => entry.mine);
    return mine && showBrief(one.score, mine);
  }

  function finish({ scenario, level, result, unranked }: Finish) {
    const { score } = result;
    if (!score || unranked || isNothing(scenario.score, score)) return setSaved(null);
    setSaved("saving");
    startTransition(async () => {
      const run = { ...score, scenario: scenario.id, board: boardOf(scenario, level), version: SCORE_VERSION };
      const answer = await saveRun(run).catch((): Saved => ({ ok: false, error: "This run could not be saved. Check your connection." }));
      setSaved(answer);
    });
  }

  const next = SCENARIOS[(SCENARIOS.indexOf(scenario) + 1) % SCENARIOS.length];
  const choose = (id: string) => saveSettings({ scenario: id });
  const plays = [...new Set(scenario.defenders.map(({ strategy }) => strategy))];

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[230px_minmax(0,1fr)]">
      <div className="max-lg:hidden"><ScenarioList scenario={scenario} best={ownBest} onChange={choose} /></div>
      <div className="flex min-w-0 flex-col gap-6">
        <div className="lg:hidden"><ScenarioSelect scenario={scenario} onChange={choose} /></div>
        <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-4">
          <div className="flex max-w-xl min-w-64 flex-1 flex-col gap-1">
            <h2 className="text-2xl font-semibold tracking-tight">{scenario.name}</h2>
            <p>{scenario.brief}</p>
            <p className="text-sm text-muted-foreground">{scenario.tip}</p>
          </div>
          {solo ? null : (
            <div className="w-64 max-w-full">
              <Choice
                label="Defense" hint={LEVELS[level].hint} value={level} options={LEVEL_OPTIONS}
                onChange={(next) => saveSettings({ level: next })}
              />
            </div>
          )}
        </div>
        <StageView setup={setup} saved={saved} onDone={finish} onNext={() => choose(next.id)} />
        {plays.length > 0 ? (
          <dl className="flex flex-col gap-1 text-sm">
            {plays.map((play) => (
              <div key={play} className="flex flex-wrap gap-x-2">
                <dt className="font-medium">{STRATEGIES[play].label}</dt>
                <dd className="text-muted-foreground">{STRATEGIES[play].hint}</dd>
              </div>
            ))}
          </dl>
        ) : null}
        <div className="grid items-start gap-6 md:grid-cols-2">
          <BoardCard scenario={scenario} board={solo ? "solo" : level} ranking={boards[boardKey(scenario.id, solo ? "solo" : level)]} />
          <SettingsCard settings={settings} steady={steady} />
        </div>
      </div>
    </div>
  );
}
