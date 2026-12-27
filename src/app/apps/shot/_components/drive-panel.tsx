"use client";

import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import type { Dispatch, SetStateAction } from "react";
import { Card } from "@/components/card";
import { solveDrive } from "../_lib/drive";
import type { Ball } from "../_lib/flight";
import { MOTORS } from "../_lib/motors";
import type { DriveInputs } from "../_lib/settings";
import type { Shooter, Solution } from "../_lib/shooter";
import {
  DEGREE,
  INCH,
  POUND_FORCE,
  POUND_INCH_SQUARED,
  RPM,
} from "../_lib/units";
import { BurstChart } from "./burst-chart";
import { Choice, Dial, Stat } from "./controls";

/**
 * Friction coefficient guessed from the tread's Shore A hardness: 1.3 at 30A,
 * 1.0 at 60A, 0.65 at 95A. Nobody publishes this for FRC wheels on foam, so it is
 * a straight line through what teams report, not a measurement.
 */
const frictionFor = (durometer: number) => 1.6 - 0.01 * durometer;

const rpm = (radPerSecond: number) =>
  `${(Math.round(radPerSecond / RPM / 10) * 10).toLocaleString()} RPM`;
const seconds = (value: number) =>
  Number.isFinite(value) ? `${value.toFixed(2)} s` : "Never";

export function DrivePanel({
  inputs,
  onChange,
  ball,
  shooter,
  solution,
}: {
  inputs: DriveInputs;
  onChange: Dispatch<SetStateAction<DriveInputs>>;
  ball: Ball;
  shooter: Shooter;
  solution: Solution;
}) {
  const set = <K extends keyof DriveInputs>(key: K, value: DriveInputs[K]) =>
    onChange((current) => ({ ...current, [key]: value }));

  if (!solution.ok) {
    return (
      <Card>
        <p className="text-sm text-muted-foreground">
          Find a shot that works in step 1 first. This step sizes the motors for
          it.
        </p>
      </Card>
    );
  }

  const motor = MOTORS.find((m) => m.id === inputs.motorId) ?? MOTORS[0];
  const result = solveDrive(
    {
      motor,
      count: inputs.count,
      ratio: inputs.ratio,
      inertia: inputs.inertia * POUND_INCH_SQUARED,
      currentLimit: inputs.currentLimit,
      compression: inputs.compression * INCH,
      firmness: (inputs.firmness * POUND_FORCE) / INCH,
      grip: frictionFor(inputs.durometer),
      wrap: inputs.wrap * DEGREE,
      rate: inputs.rate,
    },
    shooter,
    ball,
    solution.wheelSpeed,
  );

  const tooSlow = result.headroom < 0;
  const slips = result.gripMargin < 1;
  const firstMiss = result.burst.findIndex(
    (speed) => speed < solution.slowest || speed > solution.fastest,
  );
  const fades = firstMiss !== -1;
  const good = !tooSlow && !slips && !fades;

  let headline: string;
  let detail: string;
  if (tooSlow) {
    headline = "Can't reach speed";
    detail = `The shot needs the flywheel set to ${rpm(result.setpoint)}, and this tops out near ${rpm(result.topSpeed)}. Gear the wheel faster, use a bigger wheel, or pick a faster motor.`;
  } else if (slips) {
    headline = "The ball slips";
    detail =
      shooter.kind === "hood"
        ? "The wheel cannot grip hard enough to get the ball up to speed before it leaves. Squeeze it more, wrap the hood further around, or use a softer wheel."
        : "The rollers cannot grip hard enough to get the ball up to speed before it leaves. Squeeze it more or use softer wheels.";
  } else if (fades) {
    headline = `Ball ${firstMiss + 1} misses`;
    detail = `Firing ${inputs.rate} a second, the flywheel has not recovered by ball ${firstMiss + 1}. Fire slower, add motor, or use a heavier flywheel.`;
  } else {
    headline = `Ready in ${seconds(result.spinUp)}`;
    detail = `Set the flywheel to ${rpm(result.setpoint)}. Each ball takes ${(result.dip * 100).toFixed(1)}% of its speed, and every ball of a ${inputs.rate}-a-second burst still scores.`;
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
      <Card
        className="flex flex-col gap-5 lg:sticky lg:top-5"
        aria-live="polite"
      >
        <div className="flex flex-col gap-1">
          <p
            className={`text-3xl font-bold tracking-tight sm:text-4xl ${good ? "text-accent" : "text-destructive"}`}
          >
            {headline}
          </p>
          <p className="text-sm text-muted-foreground">{detail}</p>
        </div>

        <figure className="flex flex-col gap-1">
          <figcaption className="text-sm font-medium">
            Flywheel speed as each ball leaves
            <span className="font-normal text-muted-foreground">
              {" "}
              (RPM, {inputs.rate} a second)
            </span>
          </figcaption>
          <BurstChart
            burst={result.burst}
            slowest={solution.slowest}
            fastest={solution.fastest}
          />
          <p className="text-xs text-muted-foreground">
            The shaded band is the range of speeds that score, from step 1.
          </p>
        </figure>

        <dl className="grid grid-cols-2 gap-4 rounded-2xl bg-accent-soft p-4 sm:grid-cols-3">
          <Stat
            label="Set the flywheel to"
            value={rpm(result.setpoint)}
            detail={`${rpm(solution.wheelSpeed)} as the ball leaves`}
          />
          <Stat
            label="Speed to spare"
            value={`${Math.round(result.headroom * 100)}%`}
            detail={`Tops out near ${rpm(result.topSpeed)}`}
            warn={result.headroom < 0.15}
          />
          <Stat
            label="Spin-up"
            value={seconds(result.spinUp)}
            detail="From a standstill"
          />
          <Stat
            label="Lost per ball"
            value={`${(result.dip * 100).toFixed(1)}%`}
            detail={`Back in ${seconds(result.recovery)}`}
          />
          <Stat
            label="Grip"
            value={
              Number.isFinite(result.gripMargin)
                ? `${result.gripMargin.toFixed(1)}×`
                : "–"
            }
            detail={`What the shot needs. Squeezed with ${(result.squeeze / POUND_FORCE).toFixed(1)} lb`}
            warn={slips}
          />
          <Stat
            label="Power while firing"
            value={`${Math.round(result.power)} W`}
            detail={`About ${(result.power / 12).toFixed(0)} A from the battery`}
          />
        </dl>
      </Card>

      <div className="flex flex-col gap-6">
        <Card className="flex flex-col gap-6">
          <h3 className="text-xl font-semibold tracking-tight">Motors</h3>
          <Field>
            <FieldLabel>Motor</FieldLabel>
            <Select
              value={inputs.motorId}
              onValueChange={(next) => next && set("motorId", next as string)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MOTORS.map((option) => (
                  <SelectItem key={option.id} value={option.id}>
                    {option.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Choice
            label="How many"
            value={String(inputs.count)}
            onChange={(next) => set("count", Number(next))}
            options={["1", "2", "3", "4"].map((n) => ({ value: n, label: n }))}
          />
          <Dial
            label="Gearing"
            hint={`Flywheel turns for each motor turn. The wheel could reach ${rpm(result.topSpeed)}.`}
            value={inputs.ratio}
            onChange={(next) => set("ratio", next)}
            min={0.25}
            max={3}
            step={0.05}
            unit="×"
            digits={2}
          />
          <Dial
            label="Current limit"
            hint="Per motor. Higher recovers faster and pulls the battery down harder."
            value={inputs.currentLimit}
            onChange={(next) => set("currentLimit", next)}
            min={10}
            max={120}
            step={5}
            unit=" A"
          />
        </Card>

        <Card className="flex flex-col gap-6">
          <h3 className="text-xl font-semibold tracking-tight">Flywheel and squeeze</h3>
          <Dial
            label="Moment of inertia"
            hint="Everything on the flywheel shaft added together: the wheels that touch the ball plus any inertia wheel. More loses less speed to each ball and takes longer to spin up."
            value={inputs.inertia}
            onChange={(next) => set("inertia", next)}
            min={0.5}
            max={80}
            step={0.5}
            unit=" lb·in²"
            digits={1}
          />
          <Dial
            label="Compression"
            hint="How much narrower the gap is than the ball."
            value={inputs.compression}
            onChange={(next) => set("compression", next)}
            min={0}
            max={2.5}
            step={0.05}
            unit=" in"
            digits={2}
          />
          <Dial
            label="Balls per second"
            value={inputs.rate}
            onChange={(next) => set("rate", next)}
            min={1}
            max={12}
            unit=" / s"
          />
          <Collapsible>
            <CollapsibleTrigger>Grip details</CollapsibleTrigger>
            <CollapsiblePanel>
              <div className="flex flex-col gap-6 pt-4">
                <Dial
                  label="Ball firmness"
                  hint="Pounds to squash the ball one inch. Press yours on a scale to find out."
                  value={inputs.firmness}
                  onChange={(next) => set("firmness", next)}
                  min={1}
                  max={80}
                  unit=" lb/in"
                />
                <Dial
                  label="Wheel durometer"
                  hint={`Softer grips better. A rule of thumb, not a measurement: ${inputs.durometer}A is treated as a friction coefficient of ${frictionFor(inputs.durometer).toFixed(2)}.`}
                  value={inputs.durometer}
                  onChange={(next) => set("durometer", next)}
                  min={30}
                  max={95}
                  step={5}
                  unit="A"
                />
                {shooter.kind === "hood" ? (
                  <Dial
                    label="Hood wrap"
                    hint="How far around the flywheel the ball stays squeezed."
                    value={inputs.wrap}
                    onChange={(next) => set("wrap", next)}
                    min={10}
                    max={180}
                    step={5}
                    unit="°"
                  />
                ) : null}
              </div>
            </CollapsiblePanel>
          </Collapsible>
        </Card>
      </div>
    </div>
  );
}
