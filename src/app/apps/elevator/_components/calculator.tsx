"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
  SliderValue,
} from "@ui-sdk/react/slider";
import { useState } from "react";
import { Card } from "@/components/card";
import { KITS, RIGGING_NOTE } from "../_lib/kits";
import { solveElevator, type Rigging } from "../_lib/model";
import { RANGES, type Settings } from "../_lib/settings";
import { ElevatorDiagram } from "./elevator-diagram";
import { ShareButton } from "./share-button";

function inches(value: number) {
  return `${Number(value.toFixed(1))} in`;
}

function Dial({
  label,
  hint,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  hint?: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
}) {
  return (
    <Field>
      <Slider
        value={value}
        onValueChange={(next) => onChange(next as number)}
        min={min}
        max={max}
        step={0.5}
        largeStep={6}
        format={inches}
        className="grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1"
      >
        <FieldLabel>{label}</FieldLabel>
        <SliderValue className="text-sm font-medium text-foreground" />
        <SliderControl className="col-span-2">
          <SliderTrack>
            <SliderIndicator />
            <SliderThumb />
          </SliderTrack>
        </SliderControl>
      </Slider>
      {hint ? <FieldDescription>{hint}</FieldDescription> : null}
    </Field>
  );
}

function Stat({
  label,
  value,
  detail,
  warn = false,
}: {
  label: string;
  value: string;
  detail: string;
  warn?: boolean;
}) {
  return (
    <div className="flex flex-col gap-0.5 max-[460px]:grid max-[460px]:grid-cols-[1fr_auto] max-[460px]:items-center">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={`text-xl font-semibold tracking-tight tabular-nums ${warn ? "text-destructive" : ""}`}
      >
        {value}
      </dd>
      <dd className="col-span-2 text-xs text-muted-foreground">{detail}</dd>
    </div>
  );
}

export function Calculator({ initial }: { initial: Settings }) {
  const [goal, setGoal] = useState(initial.goal);
  const [stages, setStages] = useState(initial.stages);
  const [frameLength, setFrameLength] = useState(initial.frameLength);
  const [carriageHeight, setCarriageHeight] = useState(initial.carriageHeight);
  const [reachOffset, setReachOffset] = useState(initial.reachOffset);
  const [kitId, setKitId] = useState(initial.kitId);
  const [chosenRigging, setChosenRigging] = useState<Rigging>(initial.rigging);
  const [minOverlap, setMinOverlap] = useState(initial.minOverlap);
  const [baseHeight, setBaseHeight] = useState(initial.baseHeight);

  const kit = KITS.find((candidate) => candidate.id === kitId) ?? KITS[0];
  const rigging = kit.rigging ?? chosenRigging;
  const input = {
    goal,
    movingFrames: stages - 1,
    frameLength,
    carriageHeight,
    reachOffset,
    baseHeight,
    minOverlap,
    rigging,
  };
  const result = solveElevator(input);

  let headline: string;
  let detail: string;
  if (result.reaches) {
    headline = `Reaches ${inches(goal)}`;
    detail =
      result.margin < 0.05
        ? "With nothing to spare."
        : `With ${inches(result.margin)} to spare. It tops out at ${inches(result.highestReach)}.`;
  } else if (result.belowRange) {
    headline = `${inches(-result.margin)} too low to reach`;
    detail = `The reach point cannot go below ${inches(result.lowestReach)}.`;
  } else {
    const perStage = Math.ceil((-result.margin / stages) * 2) / 2;
    headline = `${inches(-result.margin)} short`;
    detail = `It tops out at ${inches(result.highestReach)}. Add ${inches(perStage)} of stage height, or a stage.`;
  }

  const overlap = result.overlapAtGoal;
  const overlapShort = overlap !== null && overlap < minOverlap - 0.01;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <Card
        className="flex flex-col gap-5 lg:sticky lg:top-5"
        aria-live="polite"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col gap-1">
            <p
              className={`text-3xl font-bold tracking-tight sm:text-4xl ${result.reaches ? "text-accent" : "text-destructive"}`}
            >
              {headline}
            </p>
            <p className="text-sm text-muted-foreground">{detail}</p>
          </div>
          <ShareButton
            settings={{
              goal,
              stages,
              frameLength,
              carriageHeight,
              reachOffset,
              kitId,
              rigging: chosenRigging,
              minOverlap,
              baseHeight,
            }}
          />
        </div>
        <div className="flex justify-center">
          <ElevatorDiagram input={input} result={result} />
        </div>
        <dl className="grid gap-3 min-[460px]:grid-cols-3 rounded-2xl bg-accent-soft p-4">
          <Stat
            label="Overlap at goal"
            value={overlap === null ? "–" : inches(overlap)}
            warn={overlapShort}
            detail={
              overlap === null
                ? "One stage has nothing to overlap"
                : overlapShort
                  ? `Under your ${inches(minOverlap)} minimum`
                  : `${Math.round((overlap / frameLength) * 100)}% of each stage`
            }
          />
          <Stat
            label="Stowed height"
            value={inches(result.stowedHeight)}
            detail="Top of the tubes, fully down"
          />
          <Stat
            label="Travel"
            value={inches(result.highestReach - result.lowestReach)}
            detail={`From ${inches(result.lowestReach)} up`}
          />
        </dl>
      </Card>

      <div className="flex flex-col gap-6">
        <Card className="flex flex-col gap-6">
          <h2 className="text-xl font-semibold tracking-tight">Elevator dimensions</h2>
          <Dial
            label="Goal height"
            value={goal}
            onChange={setGoal}
            {...RANGES.goal}
          />

          <Field>
            <FieldLabel>Stages</FieldLabel>
            <SegmentedControl
              value={String(stages)}
              onValueChange={(next) => next && setStages(Number(next))}
            >
              <SegmentedControlIndicator />
              {["1", "2", "3", "4"].map((count) => (
                <SegmentedControlItem key={count} value={count}>
                  {count}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
            <FieldDescription>
              Everything that moves, counting the carriage.
            </FieldDescription>
          </Field>

          <Dial
            label="Stage height"
            value={frameLength}
            onChange={setFrameLength}
            {...RANGES.frameLength}
          />
          <Dial
            label="Carriage height"
            hint="Taller is stiffer, and costs travel inch for inch."
            value={carriageHeight}
            onChange={setCarriageHeight}
            {...RANGES.carriageHeight}
          />
          <Dial
            label="Reach point"
            hint="The part of your mechanism that must hit the goal, measured up from the carriage's bottom edge."
            value={reachOffset}
            onChange={setReachOffset}
            {...RANGES.reachOffset}
          />
        </Card>

        <Card className="flex flex-col gap-6">
          <h2 className="text-xl font-semibold tracking-tight">Hardware and rigging</h2>
          <Field>
            <FieldLabel>Kit</FieldLabel>
            <Select
              value={kitId}
              onValueChange={(next) => next && setKitId(next as string)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {KITS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>{kit.note}</FieldDescription>
          </Field>

          {kit.rigging ? (
            <div className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3 text-sm">
                <span className="font-medium">Rigging</span>
                <span className="font-medium capitalize">{rigging}</span>
              </div>
              <p className="text-xs text-muted-foreground">
                {RIGGING_NOTE[rigging]} Set by the kit.
              </p>
            </div>
          ) : (
            <Field>
              <FieldLabel>Rigging</FieldLabel>
              <SegmentedControl
                value={rigging}
                onValueChange={(next) =>
                  next && setChosenRigging(next as Rigging)
                }
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="cascade">
                  Cascade
                </SegmentedControlItem>
                <SegmentedControlItem value="continuous">
                  Continuous
                </SegmentedControlItem>
              </SegmentedControl>
              <FieldDescription>{RIGGING_NOTE[rigging]}</FieldDescription>
            </Field>
          )}

          <Collapsible>
            <CollapsibleTrigger>Fine tuning</CollapsibleTrigger>
            <CollapsiblePanel>
              <div className="flex flex-col gap-6 pt-4">
                <Dial
                  label="Minimum overlap"
                  hint="How much of a stage must stay inside the one below. Teams commonly keep 6 to 8 in."
                  value={minOverlap}
                  onChange={setMinOverlap}
                  {...RANGES.minOverlap}
                />
                <Dial
                  label="Base above floor"
                  hint="Bottom of the fixed tubes to the carpet."
                  value={baseHeight}
                  onChange={setBaseHeight}
                  {...RANGES.baseHeight}
                />
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </Card>
      </div>
    </div>
  );
}
