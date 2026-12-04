# Battery Health

A log of every robot battery's CTRE Battery Beak readings, so the team can see a battery wearing out before it costs a match.

## How the team uses it

1. Add each battery once, with its name and the year it was bought. A name can be reused for a newer battery, so the year is shown beside the name everywhere ("Grizzly (2025)"); the same name twice in one year is refused.
2. Before a battery goes on the robot, beak it and log three numbers from the Beak's screen:
   - **Internal resistance** (`Rint`), in ohms, as the Beak shows it (for example `0.015`).
   - **Open-load voltage** (`V0`), in volts (for example `12.80`).
   - **Charge**, in percent (for example `100`). The Beak can show more than 100 on a battery fresh off the charger, so the form accepts up to 150.
3. The reading is stamped with the current time. There is no date field: log it when you measure it.
4. If a battery misbehaves in a match, press **Mark fishy** and say what happened. It stays marked, and red in the charts, until someone presses **Clear fishy**.

The three charts (resistance, voltage, charge) show every battery over time. Click a line, or a battery's name in the list, to follow one battery; its full history appears at the bottom, where a mistyped reading can be deleted.

## What counts as a bad battery

CTRE publishes no number. The app uses WPILib's guidance: a battery above **0.020 Ω** should probably stay out of competition. That is the dashed line on the resistance chart and the "Over 0.020" note in the list. It is one constant, `RESISTANCE_LIMIT` in `_lib/types.ts`.

Let a battery rest about 15 minutes after charging before beaking it, or the numbers flatter it.

Sources:

- WPILib, Robot Battery Basics: https://docs.wpilib.org/en/stable/docs/hardware/hardware-basics/robot-battery.html
- CTRE Battery Beak user manual (mirror): https://datasheet.sic-components.com/Beak-User-Manual.pdf

## Things to know

- **No login.** BearTools has no accounts yet, so anyone who can open the page can add batteries, log readings, mark fishy and delete readings.
- Charge was added after the first readings were logged. Those older readings show a dash for charge and are left off the charge chart.
- Batteries cannot be renamed or deleted from the page yet. Deleting a battery row in the database also deletes its readings.
- The charts are hand-written SVG (`_components/trend-chart.tsx`); no chart package is installed.

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: loads the batteries on the server and hands them to the dashboard.
- `_db/schema.ts`: the tables `batteries_batteries` and `batteries_readings`.
- `_actions.ts`: server actions that add a battery, log a reading, set or clear fishy, and delete a reading.
- `_lib/load.ts`: reads every battery with its readings.
- `_lib/types.ts`: shared shapes, input limits and `RESISTANCE_LIMIT`.
- `_lib/format.ts`: number and date formatting.
- `_components/battery-dashboard.tsx`: the page layout and which battery is selected.
- `_components/log-reading-form.tsx`, `add-battery-dialog.tsx`, `fishy-control.tsx`: the forms.
- `_components/trend-chart.tsx`: one line chart, used three times.
