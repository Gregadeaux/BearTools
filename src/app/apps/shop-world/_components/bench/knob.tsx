"use client";

import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider";

const FINE = 0.01;
const KEY_STEP = 0.05;

/** A slider from 0 to 1. Dragging is smooth, and the arrow keys take bigger steps. Page Up and Page Down go further still. */
export function Knob({ value, onChange, className }: { value: number; onChange(value: number): void; className?: string }) {
  return (
    <Slider
      min={0}
      max={1}
      step={FINE}
      largeStep={0.2}
      value={value}
      onValueChange={(next, { reason }) => {
        const by = next - value;
        const small = reason === "step-key" && Math.abs(by) < FINE * 1.5;
        const to = small ? Math.min(1, Math.max(0, value + Math.sign(by) * KEY_STEP)) : next;
        onChange(Math.round(to * 100) / 100);
      }}
      format={{ style: "percent" }}
      className={className}
    >
      <SliderControl className="h-7!">
        <SliderTrack className="h-2! rounded-full! bg-(--toolbox-ink)/12!">
          <SliderIndicator className="bg-(--accent-amber)!" />
          <SliderThumb className="size-5! border-0! bg-(--accent-amber)!" />
        </SliderTrack>
      </SliderControl>
    </Slider>
  );
}
