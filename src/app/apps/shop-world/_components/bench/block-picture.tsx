"use client";

import { useEffect, useRef } from "react";

/** A small picture of a block, drawn from its real model. It turns while `lively`. */
export function BlockPicture({ id, lively, className }: { id: string; lively: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const here = canvas.current;
    if (!here) return;
    here.width = 258;
    here.height = 186;
    // An empty canvas gives its memory back at once, instead of whenever the browser gets to it.
    return () => {
      here.width = here.height = 0;
    };
  }, []);

  useEffect(() => {
    let frame = 0;
    let wanted = true;
    void import("../../_three/blocks")
      .then(({ drawBlock }) => {
        const began = performance.now();
        const draw = (seconds: number) => {
          if (!wanted || !canvas.current) return;
          drawBlock(canvas.current, id, 0.65 + seconds * 0.9, seconds);
          if (lively) frame = requestAnimationFrame((now) => draw((now - began) / 1000));
        };
        draw(0);
      })
      // Without WebGL the shelf still works, just without pictures.
      .catch(() => {});
    return () => {
      wanted = false;
      cancelAnimationFrame(frame);
    };
  }, [id, lively]);

  return <canvas ref={canvas} aria-hidden="true" className={className} />;
}
