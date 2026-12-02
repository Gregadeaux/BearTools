# Shot Calculator

Works out what a flywheel shooter has to do to score, how forgiving the shot is, and which motors can deliver it. Two steps on one page.

## Step 1: the shot (no motors)

You describe the goal, the shooter and the ball. The app finds the flywheel speed that puts the ball through the middle of the opening, then fires 300 simulated shots that each wander a little, and reports how many score.

- **Goal**: opening faces up (the ball drops in, like a hoop) or sideways (the ball flies through a window in a wall); distance, height and size of the opening. Distance is measured along the floor from where the ball leaves the shooter.
- **Shooter**: release angle, flywheel diameter, release height, and what sits opposite the flywheel: a fixed **hood** or a powered **top roller** (with its diameter and its speed compared with the flywheel).
- **Variance**: ± release angle in degrees and ± flywheel speed in RPM. "±" means 19 shots in 20 fall inside it (two standard deviations of a bell curve).
- **Ball**: a game piece preset, or your own diameter and weight.

The **speed window** is the most useful output: how far off the wheel speed can be and still score. The app also suggests the release angle with the widest window.

## Step 2: the shooter (motors)

Takes the wheel speed and speed window from step 1 and asks whether a real drive can hold it: motor, how many, gearing, current limit, flywheel weight, compression, and balls per second. The small chart shows the flywheel speed as each of 8 balls in a burst leaves, against the band of speeds that score.

## Sharing

The **Share** button puts every setting from both steps in the address bar and copies the link. Opening the link restores them. Values outside a slider's range are pulled back inside it, and anything missing falls back to the default.

## The physics

Everything is calculated in SI units in `_lib/`; the page converts to inches, feet and pounds.

**Flight** (`_lib/flight.ts`). The ball is stepped through the air with fourth-order Runge-Kutta under three forces:

- gravity;
- air drag, `½·ρ·Cd·A·v²`, with `Cd = 0.47`;
- Magnus lift from spin, `½·ρ·CL·A·v²`, with `CL` from the spin ratio `S = r·ω/v`: `1.5·S` below 0.1, then `0.09 + 0.6·S` (Sawicki, Hubbard and Stronge 2003), held flat above `S = 0.5`.

**Launch** (`_lib/shooter.ts`). If the ball grips both surfaces without slipping, its centre leaves at the average of the two surface speeds and it spins from their difference. A hood does not move, so a hooded shooter throws at half the wheel's rim speed with heavy backspin.

**Speed lost per ball** (`_lib/drive.ts`). The friction that speeds the ball up is the same friction that slows the wheel down, so the loss follows from conservation of angular momentum. For a hood this is the same result as Team 449's 2026 paper and the current ReCalc: `ω_after / ω_before = 1 / (1 + m·R²·(1 + k) / (4·I))`, where `k` is 0.4 for a solid ball. The app therefore tells you to **set** the flywheel faster than the shot needs.

**Motors**. The usual DC motor line (torque falls in a straight line from stall to free speed), capped by the current limit, times the motor count, with 90% efficiency. Spin-up and recovery times come from stepping that torque against the flywheel's inertia. You give the flywheel's moment of inertia directly, in lb·in²: add up everything on the flywheel shaft (the wheels that touch the ball plus any SDS or WCP inertia wheel). A solid disc is `½ × weight × radius²`, so a 2 lb, 4 in wheel is 4 lb·in². Something geared to spin faster or slower than the flywheel counts as its inertia times the speed ratio squared.

**Grip**. The ball is treated as a spring: squeeze force = firmness × compression. Friction available = squeeze × the wheel's friction coefficient, which is guessed from its durometer (below). The shot needs enough friction to deliver the ball's whole momentum while it is in contact. "Grip 1.4×" means 40% more than needed.

## What to trust, and what not to

- The flight model and the speed-lost-per-ball model are standard physics. The no-slip assumption is not: real shooters slip, and nobody has published a measured figure. Expect to need somewhat more RPM than the app says. Treat the number as a starting point and tune on the robot.
- **Lift is the least certain part of the flight.** The formula was fitted to baseballs and only measured up to `S ≈ 0.5`; a hooded shot starts near `S = 1`. Smooth balls can even lift the wrong way.
- **Drag**: teams have measured `Cd` from 0.45 (2017 Fuel) to 0.63 (2026 Fuel) with drop tests. The app uses 0.47.
- **Durometer to friction is a rule of thumb I made up**, a straight line from 1.3 at 30A to 0.65 at 95A. Nobody publishes friction for FRC wheels on foam. Durometer also changes how the squeeze is shared between wheel and ball, which is not modelled.
- **Grip is an estimate.** Ball firmness values in the presets are guesses, not measurements. Press your ball on a scale and set "Ball firmness" yourself. Compression's other effects (energy lost squashing the ball, wear, jams) are not modelled.
- **Motor numbers are ReCalc's** (read December 2026). REV's own pages list much lower stall torque for the NEO (2.6 N·m against 4.2) and NEO Vortex (3.6 against 5.96).
- The 2020 Power Cell's weight is not in its manual; the preset uses the commonly quoted 5 oz.
- Not modelled: a moving robot, battery sag, the top roller's own inertia, spin slowing down in flight, bounces off the rim.

## Sources

- Motors: ReCalc, https://github.com/tervay/recalc/blob/main/app/lib/models/Motor.ts
- Speed lost per ball: Team 449, "Flywheel Shot Analysis: Correction and Extension" (2026), https://robot.mbhs.edu/media/whitepapers/2026/flywheel-calculations-latest.pdf; ReCalc's implementation, https://github.com/tervay/recalc/blob/main/app/lib/math/ballShot.ts
- Lift: Nathan, "The effect of spin on the flight of a baseball" (2008), https://baseball.physics.illinois.edu/AJPFeb08.pdf, quoting Sawicki, Hubbard and Stronge (2003)
- Drag measurements: https://www.chiefdelphi.com/t/terminal-velocity-of-the-fuel-balls/154587/14 and https://www.chiefdelphi.com/t/a-model-based-approach-to-shooting-on-the-move-team-5987-galaxia/518256
- Game pieces: the 2026, 2022, 2020 and 2017 game manuals, for example https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf (section 5.10.1)
- Compression for 2026 Fuel (¾ to 1 in is common): https://www.chiefdelphi.com/t/what-have-people-found-to-be-the-best-compression-for-fuel-in-hooded-shooters/511357

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: reads settings from the link, then renders the calculator. Nothing is stored.
- `_lib/units.ts`: inch, foot, pound, degree and RPM conversions.
- `_lib/flight.ts`: one ball flying through the air, and whether it scores.
- `_lib/shooter.ts`: wheel speed to launch, the solver, the speed window, the best angle, and the 300-shot scatter.
- `_lib/drive.ts`: motors, speed lost per ball, spin-up, recovery, bursts and grip.
- `_lib/motors.ts`, `_lib/balls.ts`: the data.
- `_lib/settings.ts`: every setting, its default, and how it is written to and read from a shared link.
- `_components/shot-calculator.tsx`: the page's state and step 1.
- `_components/drive-panel.tsx`: step 2.
- `_components/shot-diagram.tsx`, `burst-chart.tsx`: the two pictures (hand-written SVG).
- `_components/share-button.tsx`: the Share button.
- `_components/controls.tsx`: the slider, choice and number pieces both steps share.
