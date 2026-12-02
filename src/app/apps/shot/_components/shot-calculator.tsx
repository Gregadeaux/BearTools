"use client";

import { Button } from "@ui-sdk/react/button";
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from "@ui-sdk/react/collapsible";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { useDeferredValue, useMemo, useState } from "react";
import { Card } from "@/components/card";
import { BALLS, CUSTOM_BALL } from "../_lib/balls";
import type { Ball, Goal } from "../_lib/flight";
import { MOTORS } from "../_lib/motors";
import {
  mostForgivingAngle,
  scatter,
  solveShot,
  type Shooter,
} from "../_lib/shooter";
import { DEGREE, FOOT, INCH, POUND, RPM } from "../_lib/units";
import { Choice, Dial, Stat, StepHeading } from "./controls";
import { DrivePanel, type DriveInputs } from "./drive-panel";
import { ShotDiagram } from "./shot-diagram";

const SHOTS = 300;
const DRAWN = 40;

const FIRST_BALL = BALLS[0];

/** Everything on the page that the person can change. Inches, feet, pounds, degrees. */
type Inputs = {
  ballId: string;
  ballDiameter: number;
  ballWeight: number;
  ballInertia: number;
  shooterKind: Shooter["kind"];
  wheelDiameter: number;
  rollerDiameter: number;
  rollerRatio: number;
  angle: number;
  releaseHeight: number;
  goalKind: Goal["kind"];
  goalHeight: number;
  goalDistance: number;
  goalOpening: number;
  /** Nearly every shot is within this many degrees of the release angle. */
  angleSpread: number;
  /** Nearly every shot is within this many RPM of the wheel speed. */
  speedSpread: number;
};

const DEFAULTS: Inputs = {
  ballId: FIRST_BALL.id,
  ballDiameter: FIRST_BALL.diameter,
  ballWeight: FIRST_BALL.weight,
  ballInertia: FIRST_BALL.inertia,
  shooterKind: "hood",
  wheelDiameter: 4,
  rollerDiameter: 2,
  rollerRatio: 1,
  angle: 60,
  releaseHeight: 20,
  goalKind: "top",
  goalHeight: 72,
  goalDistance: 10,
  goalOpening: 42,
  angleSpread: 1,
  speedSpread: 75,
};

const DRIVE_DEFAULTS: DriveInputs = {
  motorId: MOTORS[0].id,
  count: 1,
  ratio: 1,
  flywheelWeight: 2,
  currentLimit: 60,
  compression: 0.75,
  rate: 4,
  firmness: FIRST_BALL.firmness,
  grip: 1,
  wrap: 60,
};

const WHY_NOT = {
  "no-fit": "The ball is bigger than the opening.",
  under:
    "The ball comes up underneath the goal. Aim steeper, or shoot from further back.",
  unreachable:
    "At this angle the ball never gets there, however fast the wheel spins. Aim steeper.",
} as const;

const rpm = (radPerSecond: number) =>
  `${(Math.round(radPerSecond / RPM / 10) * 10).toLocaleString()} RPM`;

export function ShotCalculator() {
  const [inputs, setInputs] = useState(DEFAULTS);
  const [drive, setDrive] = useState(DRIVE_DEFAULTS);
  const set = <K extends keyof Inputs>(key: K, value: Inputs[K]) =>
    setInputs((current) => ({ ...current, [key]: value }));

  // The sliders stay smooth while the simulation catches up.
  const settled = useDeferredValue(inputs);

  const model = useMemo(() => {
    const ball: Ball = {
      diameter: settled.ballDiameter * INCH,
      mass: settled.ballWeight * POUND,
      inertia: settled.ballInertia,
    };
    const shooter: Shooter = {
      kind: settled.shooterKind,
      wheelDiameter: settled.wheelDiameter * INCH,
      rollerDiameter: settled.rollerDiameter * INCH,
      rollerRatio: settled.rollerRatio,
      angle: settled.angle * DEGREE,
      height: settled.releaseHeight * INCH,
    };
    const goal: Goal = {
      kind: settled.goalKind,
      distance: settled.goalDistance * FOOT,
      height: settled.goalHeight * INCH,
      opening: settled.goalOpening * INCH,
    };
    const solution = solveShot(ball, shooter, goal);
    const spread = solution.ok
      ? scatter(
          ball,
          shooter,
          goal,
          solution.wheelSpeed,
          // "Plus or minus" covers 19 shots in 20, which is two standard deviations.
          {
            angle: (settled.angleSpread * DEGREE) / 2,
            speed: (settled.speedSpread * RPM) / 2,
          },
          SHOTS,
        )
      : null;
    return { ball, shooter, goal, solution, spread };
  }, [settled]);

  // Searching every angle is slow, so it only reruns when something other than the angle changes.
  const {
    ballDiameter,
    ballWeight,
    ballInertia,
    shooterKind,
    wheelDiameter,
    rollerDiameter,
    rollerRatio,
    releaseHeight,
    goalKind,
    goalHeight,
    goalDistance,
    goalOpening,
  } = settled;
  const forgiving = useMemo(() => {
    const best = mostForgivingAngle(
      {
        diameter: ballDiameter * INCH,
        mass: ballWeight * POUND,
        inertia: ballInertia,
      },
      {
        kind: shooterKind,
        wheelDiameter: wheelDiameter * INCH,
        rollerDiameter: rollerDiameter * INCH,
        rollerRatio,
        angle: 0,
        height: releaseHeight * INCH,
      },
      {
        kind: goalKind,
        distance: goalDistance * FOOT,
        height: goalHeight * INCH,
        opening: goalOpening * INCH,
      },
    );
    return best ? Math.round(best.angle / DEGREE) : null;
  }, [
    ballDiameter,
    ballWeight,
    ballInertia,
    shooterKind,
    wheelDiameter,
    rollerDiameter,
    rollerRatio,
    releaseHeight,
    goalKind,
    goalHeight,
    goalDistance,
    goalOpening,
  ]);

  const { ball, shooter, goal, solution, spread } = model;
  const made = spread ? Math.round(spread.made * 100) : 0;
  const windowPercent = solution.ok
    ? ((solution.fastest - solution.slowest) / (2 * solution.wheelSpeed)) * 100
    : 0;

  function chooseBall(id: string) {
    const preset = BALLS.find((candidate) => candidate.id === id);
    if (!preset) return set("ballId", CUSTOM_BALL);
    setInputs((current) => ({
      ...current,
      ballId: preset.id,
      ballDiameter: preset.diameter,
      ballWeight: preset.weight,
      ballInertia: preset.inertia,
    }));
    setDrive((current) => ({ ...current, firmness: preset.firmness }));
  }
  const setBall = (key: "ballDiameter" | "ballWeight", value: number) =>
    setInputs((current) => ({ ...current, ballId: CUSTOM_BALL, [key]: value }));

  return (
    <div className="flex flex-col gap-12">
      <section className="flex flex-col gap-5">
        <StepHeading
          step={1}
          title="The shot"
          blurb="What the ball has to do to score. No motors yet."
        />
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,6fr)_minmax(0,5fr)]">
          <Card
            className="flex flex-col gap-5 lg:sticky lg:top-20"
            aria-live="polite"
          >
            {solution.ok ? (
              <div className="flex flex-col gap-1">
                <p
                  className={`text-4xl font-semibold tracking-tight ${made >= 50 ? "text-accent" : "text-destructive"}`}
                >
                  Scores {made} in 100
                </p>
                <p className="text-sm text-muted-foreground">
                  With the flywheel at {rpm(solution.wheelSpeed)} as the ball
                  leaves. Anywhere from {rpm(solution.slowest)} to{" "}
                  {rpm(solution.fastest)} still scores.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-1">
                <p className="text-4xl font-semibold tracking-tight text-destructive">
                  Can&apos;t make this shot
                </p>
                <p className="text-sm text-muted-foreground">
                  {WHY_NOT[solution.reason]}
                </p>
              </div>
            )}

            <ShotDiagram
              ball={ball}
              shooter={shooter}
              goal={goal}
              ideal={solution.ok ? solution.flight : null}
              sample={spread ? spread.flights.slice(0, DRAWN) : []}
            />
            <p className="-mt-3 text-xs text-muted-foreground">
              Drawn to scale. The bold arc is the perfect shot; the faint ones
              are {DRAWN} of {SHOTS} simulated shots with the variance you set,
              red where they miss.
            </p>

            {solution.ok ? (
              <dl className="grid grid-cols-2 gap-4 border-t border-border pt-5 sm:grid-cols-3">
                <Stat
                  label="Exit speed"
                  value={`${(solution.launch.speed / FOOT).toFixed(1)} ft/s`}
                  detail={
                    shooter.kind === "hood"
                      ? "Half the wheel's rim speed"
                      : "Average of the two rim speeds"
                  }
                />
                <Stat
                  label={solution.launch.spin >= 0 ? "Backspin" : "Topspin"}
                  value={rpm(Math.abs(solution.launch.spin))}
                  detail={
                    solution.launch.spin >= 0
                      ? "Lifts the ball as it flies"
                      : "Pushes the ball down as it flies"
                  }
                />
                <Stat
                  label="Speed window"
                  value={`±${windowPercent.toFixed(1)}%`}
                  detail="How far off the wheel can be"
                  warn={windowPercent < 2}
                />
                <Stat
                  label="Peak height"
                  value={`${Math.round(solution.flight.apex / INCH)} in`}
                  detail="Centre of the ball"
                />
                <Stat
                  label="Arrives at"
                  value={`${Math.round(Math.abs(solution.flight.entryAngle) / DEGREE)}°`}
                  detail={
                    solution.flight.entryAngle >= 0
                      ? "Falling, from level"
                      : "Still rising, from level"
                  }
                />
                <Stat
                  label="Energy per shot"
                  value={`${solution.energy.toFixed(1)} J`}
                  detail={`In the air for ${solution.flight.time.toFixed(2)} s`}
                />
              </dl>
            ) : null}
          </Card>

          <div className="flex flex-col gap-6">
            <Card className="flex flex-col gap-6">
              <h3 className="font-medium">Goal</h3>
              <Choice
                label="Opening faces"
                value={inputs.goalKind}
                onChange={(next) => set("goalKind", next)}
                options={[
                  { value: "top", label: "Up" },
                  { value: "side", label: "Sideways" },
                ]}
                hint={
                  inputs.goalKind === "top"
                    ? "The ball drops in from above, like a hoop."
                    : "The ball flies through a window in a wall."
                }
              />
              <Dial
                label="Distance"
                hint="Along the floor, from where the ball leaves the shooter to the middle of the opening."
                value={inputs.goalDistance}
                onChange={(next) => set("goalDistance", next)}
                min={2}
                max={40}
                step={0.5}
                unit=" ft"
                digits={1}
              />
              <Dial
                label={
                  inputs.goalKind === "top" ? "Rim height" : "Middle of window"
                }
                value={inputs.goalHeight}
                onChange={(next) => set("goalHeight", next)}
                min={12}
                max={120}
                unit=" in"
              />
              <Dial
                label={
                  inputs.goalKind === "top" ? "Opening width" : "Window height"
                }
                value={inputs.goalOpening}
                onChange={(next) => set("goalOpening", next)}
                min={6}
                max={72}
                unit=" in"
              />
            </Card>

            <Card className="flex flex-col gap-6">
              <h3 className="font-medium">Shooter</h3>
              <Dial
                label="Release angle"
                hint={
                  forgiving !== null && Math.abs(forgiving - inputs.angle) > 2
                    ? undefined
                    : "Up from level. Steeper shots arrive steeper."
                }
                value={inputs.angle}
                onChange={(next) => set("angle", next)}
                min={15}
                max={85}
                unit="°"
              />
              {forgiving !== null && Math.abs(forgiving - inputs.angle) > 2 ? (
                <div className="-mt-3 flex flex-wrap items-center justify-between gap-2 rounded-ui bg-accent-soft px-3 py-2 text-sm">
                  <span>
                    {forgiving}° forgives the most wheel-speed error from here.
                  </span>
                  <Button onClick={() => set("angle", forgiving)}>
                    Use {forgiving}°
                  </Button>
                </div>
              ) : null}
              <Choice
                label="Opposite the flywheel"
                value={inputs.shooterKind}
                onChange={(next) => set("shooterKind", next)}
                options={[
                  { value: "hood", label: "Hood" },
                  { value: "roller", label: "Top roller" },
                ]}
                hint={
                  inputs.shooterKind === "hood"
                    ? "A fixed curved plate. The ball rolls along it and leaves with lots of backspin."
                    : "A second powered roller. The ball leaves faster for the same RPM, with less spin."
                }
              />
              <Dial
                label="Flywheel diameter"
                value={inputs.wheelDiameter}
                onChange={(next) => set("wheelDiameter", next)}
                min={2}
                max={8}
                step={0.25}
                unit=" in"
                digits={2}
              />
              {inputs.shooterKind === "roller" ? (
                <>
                  <Dial
                    label="Roller diameter"
                    value={inputs.rollerDiameter}
                    onChange={(next) => set("rollerDiameter", next)}
                    min={1}
                    max={8}
                    step={0.25}
                    unit=" in"
                    digits={2}
                  />
                  <Dial
                    label="Roller speed"
                    hint="Compared with the flywheel's RPM. Equal rim speeds mean no spin."
                    value={inputs.rollerRatio}
                    onChange={(next) => set("rollerRatio", next)}
                    min={0.25}
                    max={3}
                    step={0.05}
                    unit="×"
                    digits={2}
                  />
                </>
              ) : null}
              <Dial
                label="Release height"
                hint="Centre of the ball above the floor as it leaves."
                value={inputs.releaseHeight}
                onChange={(next) => set("releaseHeight", next)}
                min={4}
                max={48}
                unit=" in"
              />
            </Card>

            <Card className="flex flex-col gap-6">
              <div>
                <h3 className="font-medium">Variance</h3>
                <p className="text-sm text-muted-foreground">
                  No shooter repeats exactly. Say how far yours wanders and the
                  simulation fires {SHOTS} shots that wander that much.
                </p>
              </div>
              <Dial
                label="Release angle"
                hint="Nearly every shot leaves within this much of the angle above."
                value={inputs.angleSpread}
                onChange={(next) => set("angleSpread", next)}
                min={0}
                max={5}
                step={0.1}
                unit="°"
                digits={1}
                prefix="±"
              />
              <Dial
                label="Flywheel speed"
                hint="Nearly every shot leaves with the wheel within this much of its target."
                value={inputs.speedSpread}
                onChange={(next) => set("speedSpread", next)}
                min={0}
                max={500}
                step={5}
                unit=" RPM"
                prefix="±"
              />
            </Card>

            <Card className="flex flex-col gap-6">
              <h3 className="font-medium">Ball</h3>
              <Field>
                <FieldLabel>Game piece</FieldLabel>
                <Select
                  value={inputs.ballId}
                  onValueChange={(next) => next && chooseBall(next as string)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BALLS.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.name}
                      </SelectItem>
                    ))}
                    <SelectItem value={CUSTOM_BALL}>Custom</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription>
                  Sets the size and weight below. Change either for your own
                  ball.
                </FieldDescription>
              </Field>
              <Collapsible>
                <CollapsibleTrigger>Size and weight</CollapsibleTrigger>
                <CollapsiblePanel>
                  <div className="flex flex-col gap-6 pt-4">
                    <Dial
                      label="Diameter"
                      value={inputs.ballDiameter}
                      onChange={(next) => setBall("ballDiameter", next)}
                      min={2}
                      max={14}
                      step={0.05}
                      unit=" in"
                      digits={2}
                    />
                    <Dial
                      label="Weight"
                      hint="Heavier balls shrug off the air and cost the flywheel more speed."
                      value={inputs.ballWeight}
                      onChange={(next) => setBall("ballWeight", next)}
                      min={0.05}
                      max={2}
                      step={0.01}
                      unit=" lb"
                      digits={2}
                    />
                  </div>
                </CollapsiblePanel>
              </Collapsible>
            </Card>
          </div>
        </div>
      </section>

      <section className="flex flex-col gap-5">
        <StepHeading
          step={2}
          title="The shooter"
          blurb="Motors, gearing and squeeze that can deliver that shot, again and again."
        />
        <DrivePanel
          inputs={drive}
          onChange={setDrive}
          ball={ball}
          shooter={shooter}
          solution={solution}
        />
      </section>
    </div>
  );
}
