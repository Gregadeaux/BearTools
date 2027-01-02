# Training Sim

Swerve driving practice in the browser, for the drive team and anyone who wants to be on it. You stand behind your driver station and drive our robot past robots that play defense, through cones, or on defense yourself. 25 scenarios, each with a score and a shared leaderboard.

Driving only: there is no fuel and no scoring in the hub. This is not BearSim, the simulator you download.

## Driving

- **Gamepad** (best), **keyboard** or **touch**. The Controls tab under the picture lists the buttons. Forward is always away from you.
- Scenarios with other robots have three levels: Rookie, Solid and Elite. They differ in how late a defender reacts, how fast it drives, whether it aims at where you will be, whether it slides along with you, and whether it sees through a fake.
- Your head stays behind the wall. It follows the robot, and leans and steps aside to look around the hub, as a driver does. "Steady head" in the View tab calms that down, and is on by default for people who asked their device for less motion.
- Everyone drives the same robot, with the same stick feel: ours, as it drove on October 24, 2026. Neither is a setting, so runs compare and practice carries over.

## Leaderboard

Each scenario has one board per level and keeps everyone's best run. A run only counts without a pause, and on a computer that kept up.

The browser works out the score, so the server can only refuse what is impossible. Somebody who knows how can cheat.

**Raise `SCORE_VERSION` in `_lib/scenarios.ts`** when you change a scenario, a defender or the robot. All boards then start fresh, because old scores no longer compare. The old rows stay in the database.

## How it drives

The simulator takes 1000 steps a second. Each wheel has a motor with real limits (battery voltage, back-EMF, current limit), a module that needs time to turn, and a tire that grips the carpet only so much and slides beyond that. Bumpers squash, rub and then hit wood. Bumps tilt the robot and take weight off its wheels. Sticks arrive at 50 Hz and one packet late. Defenders are the same robot with the same physics.

Every number is in `_lib/drive-config.ts`, marked LOGS, SOURCED or ESTIMATE. These come from our October 24 matches:

| What | Value |
| --- | --- |
| Sticks | dead band 0.1 for driving and 0.133 for turning, then squared. Full stick asks for 17.5 ft/s and 1.12 turns/s |
| A thumb | takes about 80 ms to push a stick all the way, so a key does too |
| Delay in the robot | 15 ms from its computer to the motors |
| Current limit | about 43 A per drive motor (57 A on October 17, 123 A in March) |
| Losses | 1.1 N·m of drag per wheel. 74% of the torque gets through in a match, 81% with nothing in the way |
| Turning the robot | moment of inertia 9 kg·m², give or take 1.5 |
| Tread | has to slip at 0.35 m/s for three quarters of its grip, which softens every start and turn |
| Battery | 11.2 V while the drive motors rest and everything else runs, 0.0155 V less for each amp they draw |
| Grip | about 1.1 rolling and 0.8 sliding |

The moment of inertia, the tread, the delay and the match losses can't be read from a log. They are the values with which the simulated robot follows the real one best over pieces of a match. Found on one half of the matches, they also made the other half fit better.

**Estimates, to replace first:** 150 lb with everything on it (given, not weighed), center of gravity, 27.5 in frame, bumper stiffness, supply current limit, the way from the sticks to the robot's computer, and how far a driver leans.

The same moments of October 24, in the logs and replayed in here. Medians, with the number of cases in brackets:

| | Log | Simulator |
| --- | --- | --- |
| Standstill to 1 m/s | 0.38 s (5) | 0.36 s |
| Standstill to 2 m/s | 0.74 s (2) | 0.75 s |
| Starting to turn, until 1 rad/s | 0.20 s (91) | 0.20 s |
| Starting to turn, until 2 rad/s | 0.44 s (69) | 0.45 s |
| Module turn of 60 to 110°, 10 to 90% | 0.10 s (279) | 0.10 s |
| Cut of 60 to 120°, until 2 m/s the new way | 0.07 s (12) | 0.06 s |
| Stick released, until the wheels stop | 0.35 s (19) | 0.32 s |

Started from any moment of those matches with the same sticks, the simulated robot's speed is off by 0.16 m/s after 0.8 s. That is the median. In a quarter of the cases it is off by more than 0.5 m/s, and a log doesn't say when the robot was pushed or hit something. The October 17 matches fit half as well, with a median of 0.31 m/s: that robot turned and launched more slowly than its higher current limit explains.

## Our robot next to others

Measured the same way in every log: medians, with the number of cases in brackets. Launch times are for the slowest wheel, because a spinning wheel looks faster than the robot is. The October 24 numbers differ a little from the ones above, which only cover moments that could be replayed.

| | 930, Oct 24 | 930, Oct 17 | 930, March | 6324, March | 6324, Apr and May |
| --- | --- | --- | --- | --- | --- |
| Standstill to 1 m/s | 0.40 s (8) | 0.30 s (15) | 0.19 s (12) | 0.15 s (73) | 0.18 s (50) |
| Standstill to 2 m/s | 0.71, 0.89 s (2) | 0.65 s | 0.44 s | 0.36 s | 0.37 s |
| Acceleration, 0.5 to 1.5 m/s | 3.2 m/s² | 3.7 m/s² | 4.8 m/s² | 6.2 m/s² | 5.9 m/s² |
| Module turn of 60 to 110°, 10 to 90% | 0.08 s | 0.07 s | 0.04 s | 0.11 s | 0.09 s |
| Cut of 60 to 120°, until 2 m/s the new way | 0.09 s (14) | 0.13 s (17) | 0.17 s (9) | 0.11 s (63) | 0.12 s (79) |
| Stick released, until the wheels stop | 0.37 s (22) | 0.32 s (27) | 0.27 s (33) | 0.18 s (52) | 0.29 s (78) |
| Reversal, until 1.5 m/s back | too few | 0.65 s (9) | 0.24 s (11) | 0.41 s (82) | 0.46 s (49) |
| Full stick asks for | 5.4 m/s, 6.8 rad/s | 5.4, 6.7 | 3.6, 5.7 | 4.0, 9.8 | 4.1, 9.9 |
| Share of the time above 3 m/s | 13% | 10% | 10% | 16% | 19% |
| Both sticks at once | 56% | 41% | 28% | 41% | 43% |

- In October we launched about half as hard as 6324, and two thirds as hard as we did ourselves in March. That is the current limit. Our modules turn as fast as theirs or faster, and direction changes take about as long.
- Our full stick asks for more than the robot can do. On October 24 it was slower than 4.05 m/s for 99% of the time, so the last part of the stick changes little.
- On every robot the wheels skid when the stick is released: they slow down faster than the carpet can slow the robot.
- **8515** (Photon, [Spectrum 3847's developmental team](https://www.st-agnes.org/news-detail?pk=1626900)): 17 shop logs from September 2026. Most were driven on blocks, and only three launches on carpet were hard enough to measure, at roughly 5 to 6 m/s². Too few for the table.
- No log shows the delay between the stick and the robot's computer, and 6324's hold no drive motor currents.

Sources: our match logs, [6324's 2026 logs](https://frc6324.com/log-viewer/?dir=2026), [Spectrum's 2026 logs](https://github.com/Spectrum3847/2026-Robot-Logs), [MK5n ratios](https://www.chiefdelphi.com/t/frc-5000-hammerheads-2026-build-thread-open-alliance/507502), motor constants from [ReCalc](https://github.com/tervay/recalc/blob/main/app/lib/models/Motor.ts), as in the Shot Calculator.

## The field

Sizes come from section 5 of the [2026 game manual](https://firstfrc.blob.core.windows.net/frc2026/Manual/2026GameManual.pdf). Measured in its drawings instead of read in its text: the shape of the trench and the heights of the hub's parts. Not in the manual, so worth checking against the field drawings: where the tower stands along the wall (147.47 in) and how far its uprights are from the wall (43.5 in).

Left out: fuel, the depot, the outpost, and the tower's base plate and braces as something you can feel. The pinning foul is always 3 seconds.

## Change things

- **Another scenario:** add it to `SCENARIOS` in `_lib/scenarios.ts`. Courses are built with the helpers in `_lib/courses.ts`, and goals and scoring are picked from `_lib/goals.ts` and `_lib/scoring.ts`.
- **Another way to defend:** add it to `STRATEGIES`, and a play with the same name in `_lib/defender.ts`.
- **A changed robot:** a new current limit goes into `WHEEL.currentLimit`, and new stick settings into `STICKS`, both in `_lib/drive-config.ts`. For the rest, drive straight launches and stops on carpet with logging on, and compare times with the table above.
- **A new season:** `_lib/field.ts`, `_lib/scenarios.ts`, `_lib/goals.ts` and `_three/`.

## Files

- `page.tsx`, `_components/`: the page, the settings, and everything on top of the picture.
- `_game/`: runs the clock, reads the controls, and decides whether a run counts.
- `_lib/`: the simulator. `sim.ts` is one run, `physics.ts` one robot, `defender.ts` the other drivers, `navigate.ts` their paths, `head.ts` your head. Nothing in here draws, so it also runs without a browser.
- `_three/`: the 3D picture.
- `_actions.ts`, `_server/`, `_db/schema.ts`: the leaderboard. Member ids never leave the server.
