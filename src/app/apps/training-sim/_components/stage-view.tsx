"use client";

import { Button } from "@ui-sdk/react/button";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";
import type { Finish, Game, Setup } from "../_game/game";
import type { Saved } from "../_lib/boards";
import { Countdown, DonePanel, Hud, PausedPanel, ReadyPanel } from "./hud";
import { TouchSticks } from "./touch-sticks";
import { useMedia } from "./use-media";

type Props = {
  setup: Setup;
  /** What happened to the last run on its way to the leaderboard. */
  saved: Saved | "saving" | null;
  onDone: (finish: Finish) => void;
  onNext: () => void;
};

/** The picture you drive in. The 3D part only loads once this is on the screen. */
export function StageView({ setup, saved, onDone, onNext }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [game, setGame] = useState<Game | null>(null);
  const [failed, setFailed] = useState(false);
  const done = useEffectEvent(onDone);
  const firstSetup = useEffectEvent(() => setup);

  useEffect(() => {
    let made: Game | null = null;
    let wanted = true;
    import("../_game/game").then((module) => {
      if (!wanted || !canvas.current || !host.current) return;
      made = new module.Game(canvas.current, host.current, firstSetup(), (finish) => done(finish));
      setGame(made);
    }).catch(() => {
      if (wanted) setFailed(true);
    });
    return () => {
      wanted = false;
      made?.dispose();
      setGame(null);
    };
  }, []);

  useEffect(() => {
    game?.configure(setup);
  }, [game, setup]);

  return (
    <div
      ref={host}
      className="relative isolate aspect-4/3 overflow-hidden rounded-[20px] border border-border bg-muted sm:aspect-video"
    >
      <canvas
        ref={canvas} tabIndex={0} className="absolute inset-0 size-full scroll-my-4 rounded-[19px] outline-accent not-focus-visible:outline-none focus-visible:outline-2 focus-visible:-outline-offset-2"
        aria-label="The field, seen from your driver station"
      />
      {game ? <Over game={game} host={host} setup={setup} saved={saved} onNext={onNext} /> : (
        <p className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-muted-foreground">
          {failed
            ? "This browser couldn't show the field in 3D. Turn on hardware acceleration in its settings, or try another browser."
            : "Setting up the field…"}
        </p>
      )}
    </div>
  );
}

const listenFull = (changed: () => void) => {
  document.addEventListener("fullscreenchange", changed);
  return () => document.removeEventListener("fullscreenchange", changed);
};

function Over({ game, host, setup, saved, onNext }: {
  game: Game;
  host: React.RefObject<HTMLDivElement | null>;
  setup: Setup;
  saved: Saved | "saving" | null;
  onNext: () => void;
}) {
  const now = useSyncExternalStore(game.subscribe, game.getSnapshot);
  const full = useSyncExternalStore(listenFull, () => document.fullscreenElement !== null);
  const touch = useMedia("(pointer: coarse)");
  const { scenario } = setup;
  const { phase } = now;
  const driving = phase === "running" || phase === "countdown";
  const go = () => game.act("go");

  return (
    <>
      {driving ? <TouchSticks onMove={game.setThumb} /> : null}
      {phase === "running" ? <Hud scenario={scenario} now={now} /> : null}
      {phase === "countdown" ? <Countdown count={now.count} /> : null}
      {phase === "ready" ? <ReadyPanel scenario={scenario} source={now.source} touch={touch} onStart={go} /> : null}
      {phase === "paused" ? <PausedPanel onResume={go} onRestart={() => game.act("restart")} /> : null}
      {phase === "done" ? <DonePanel scenario={scenario} now={now} saved={saved} onAgain={go} onNext={onNext} /> : null}
      <div className={`absolute right-2 flex gap-2 sm:right-3 ${driving ? "bottom-2 sm:bottom-3" : "top-2 sm:top-3"}`}>
        {phase === "running" ? <Button className="bg-background/85" onClick={() => game.act("pause")}>Pause</Button> : null}
        {document.fullscreenEnabled ? (
          <Button
            className="bg-background/85"
            onClick={() => full ? document.exitFullscreen() : host.current?.requestFullscreen()}
          >
            {full ? "Exit full screen" : "Full screen"}
          </Button>
        ) : null}
      </div>
    </>
  );
}
