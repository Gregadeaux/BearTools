"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { getBlock } from "../_lib/blocks";
import { useCalm } from "./use-calm";

type DrawBlock = typeof import("../_three/blocks").drawBlock;

const FRAME_MS = 45;

/**
 * A block's model. It stands still until you point at it or drag it, because a map can hold many.
 * `lively`: it always turns. Shows nothing when the browser can't do 3D.
 */
export function SpinBlock({ block, lively = false, onPress }: { block: string; lively?: boolean; onPress?(): void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const turn = useRef({ yaw: 0.6, grabbedAt: null as number | null, moved: 0 });
  const calm = useCalm();
  const [broken, setBroken] = useState(false);
  const [isHeld, setHeld] = useState(false);
  const [isOver, setOver] = useState(false);
  const isKnown = getBlock(block) !== undefined;
  const isTurning = isHeld || (!calm && (lively || isOver));

  /** Draws one frame. False when the browser can't. */
  const draw = useEffectEvent((board: HTMLCanvasElement, drawBlock: DrawBlock, now: number) => {
    try {
      drawBlock(board, block, turn.current.yaw, calm ? 0 : now / 1000);
      return true;
    } catch {
      setBroken(true);
      return false;
    }
  });

  useEffect(() => {
    const board = canvas.current;
    if (!board || broken || !isKnown) return;
    let frame = 0;
    let last = -FRAME_MS;
    let isSeen = false;
    let isGone = false;
    let start = () => {};
    const watcher = new IntersectionObserver((entries) => {
      isSeen = entries.at(-1)?.isIntersecting ?? false;
      if (isSeen) start();
    });
    watcher.observe(board);

    import("../_three/blocks").then(
      ({ drawBlock }) => {
        const tick = (now: number) => {
          frame = 0;
          if (!isSeen || isGone) return;
          if (now - last >= FRAME_MS) {
            last = now;
            if (isTurning && turn.current.grabbedAt === null) turn.current.yaw += 0.008;
            if (!draw(board, drawBlock, now)) return;
            // One picture is enough for a block that stands still.
            if (!isTurning) {
              watcher.disconnect();
              return;
            }
          }
          frame = requestAnimationFrame(tick);
        };
        start = () => {
          if (!frame && !isGone) frame = requestAnimationFrame(tick);
        };
        if (isSeen) start();
      },
      () => setBroken(true),
    );
    return () => {
      isGone = true;
      cancelAnimationFrame(frame);
      watcher.disconnect();
    };
  }, [block, broken, isKnown, isTurning]);

  if (broken || !isKnown) return null;
  const letGo = () => {
    turn.current.grabbedAt = null;
    setHeld(false);
  };
  return (
    <canvas
      ref={canvas}
      width={640}
      height={400}
      aria-hidden="true"
      onPointerEnter={({ pointerType }) => pointerType === "mouse" && setOver(true)}
      onPointerLeave={() => setOver(false)}
      onPointerDown={(event) => {
        event.currentTarget.setPointerCapture(event.pointerId);
        turn.current.grabbedAt = event.clientX;
        turn.current.moved = 0;
        setHeld(true);
      }}
      onPointerMove={(event) => {
        const { grabbedAt } = turn.current;
        if (grabbedAt === null) return;
        const dx = event.clientX - grabbedAt;
        turn.current.yaw -= dx * 0.012;
        turn.current.moved += Math.abs(dx);
        turn.current.grabbedAt = event.clientX;
      }}
      onPointerUp={() => {
        letGo();
        if (turn.current.moved < 5) onPress?.();
      }}
      onPointerCancel={letGo}
    />
  );
}
