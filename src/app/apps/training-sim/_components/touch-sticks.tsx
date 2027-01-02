"use client";

import { useState, type PointerEvent } from "react";

/** How far a thumb moves for full stick, in pixels. */
const REACH = 56;
type Side = "left" | "right";
type Thumb = { x: number; y: number; down: boolean };

/** One half of the picture works as a stick. Its middle is wherever the thumb lands. */
function Half({ side, onMove }: { side: Side; onMove: (side: Side, thumb: Thumb) => void }) {
  const [thumb, setThumb] = useState<{ id: number; from: { x: number; y: number }; x: number; y: number } | null>(null);

  function place({ clientX, clientY, currentTarget }: PointerEvent) {
    const box = currentTarget.getBoundingClientRect();
    return { x: clientX - box.left, y: clientY - box.top };
  }
  function land(event: PointerEvent) {
    event.currentTarget.setPointerCapture(event.pointerId);
    setThumb({ id: event.pointerId, from: place(event), x: 0, y: 0 });
    onMove(side, { x: 0, y: 0, down: true });
  }
  function move(event: PointerEvent) {
    if (thumb?.id !== event.pointerId) return;
    const now = place(event);
    const x = (now.x - thumb.from.x) / REACH;
    const y = (now.y - thumb.from.y) / REACH;
    const far = Math.max(1, Math.hypot(x, y));
    setThumb({ ...thumb, x: x / far, y: y / far });
    onMove(side, { x: x / far, y: y / far, down: true });
  }
  function lift(event: PointerEvent) {
    if (thumb?.id !== event.pointerId) return;
    setThumb(null);
    onMove(side, { x: 0, y: 0, down: false });
  }

  return (
    <div
      className="relative touch-none select-none"
      onPointerDown={land} onPointerMove={move} onPointerUp={lift} onPointerCancel={lift}
    >
      {thumb ? (
        <div className="pointer-events-none absolute" style={{ left: thumb.from.x, top: thumb.from.y }}>
          <div className="absolute size-28 -translate-1/2 rounded-full border-2 border-background/80 bg-background/20" />
          <div
            className="absolute size-12 -translate-1/2 rounded-full bg-background/80"
            style={{ left: thumb.x * REACH, top: thumb.y * REACH }}
          />
        </div>
      ) : null}
    </div>
  );
}

/** Two thumbs on a phone or tablet. */
export function TouchSticks({ onMove }: { onMove: (side: Side, thumb: Thumb) => void }) {
  return (
    <div className="absolute inset-0 hidden grid-cols-2 pointer-coarse:grid">
      <Half side="left" onMove={onMove} />
      <Half side="right" onMove={onMove} />
    </div>
  );
}
