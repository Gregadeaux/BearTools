# Elevator Calculator

Answers two questions about an FRC telescoping elevator: **does it reach the goal height**, and **how much do the stages overlap when it is there**. Everything runs in the browser; nothing is saved.

## Files

- `manifest.ts`: name, description and status.
- `page.tsx`: renders the calculator.
- `_lib/model.ts`: the geometry. Pure functions, no React. Change the math here.
- `_lib/kits.ts`: what each bearing-block kit fixes about the build.
- `_lib/settings.ts`: the settings, their limits, and reading and writing them as a link.
- `_components/calculator.tsx`: state, controls and the text outputs.
- `_components/share-button.tsx`: the Share button.
- `_components/elevator-diagram.tsx`: the SVG front view.

## Sharing

**Share** writes every setting into the address bar and copies that link:

```text
/apps/elevator?goal=72&stages=2&stage=42&carriage=10&reach=5&overlap=6&base=2&kit=wcp&rigging=cascade
```

Opening the link restores the settings. A missing or invalid value falls back to its default, and numbers are clamped to the slider limits, so a hand-edited link can't break the page. The address bar only changes when Share is pressed, not on every slider move. When adding a setting, add it to `Settings`, `DEFAULTS`, `parseSettings` and `settingsQuery` in `_lib/settings.ts`.

## The model

All lengths are inches.

- **Stages** counts everything that moves, carriage included. The fixed frame does not count. "2 stages" is a fixed frame, one sliding frame and a carriage. This is the usual FRC convention.
- Every frame's upright is one **stage height** long.
- A sliding frame can rise until only the **minimum overlap** is left inside the frame below: `stage height − minimum overlap`.
- The carriage must stay on its frame: it can rise `stage height − carriage height`. A taller carriage is stiffer and gives up travel inch for inch.
- The **reach point** is the spot on the mechanism that has to hit the goal, measured up from the carriage's bottom edge. It can be above the carriage (an arm) or below it (negative).
- Lowest reach is `base above floor + reach point`. Highest reach adds the total travel.

### Rigging changes the answer

- **Continuous**: one rope or belt through every stage. Stages move one at a time, in the order friction allows, normally the carriage first. Each joint can use its own full travel. At a goal below the maximum, some frames have not moved, so the reported overlap is the joint that has extended the most.
- **Cascade**: each stage is tied to the one below, so every joint moves the same distance. The shortest joint therefore limits all of them: a carriage taller than the minimum overlap takes travel from every stage, not just one. At a goal below the maximum, the travel is shared equally and every joint keeps more overlap.

### What it leaves out

- Bearing blocks and hard stops that stand past the tube ends (WCP's stack is about 2.5 in). Stowed height is the tube alone.
- Frames of different lengths.
- Speed, force, motor choice, deflection, and each season's height rules.

## Research notes

All three kits are bearing blocks for 2×1 in tube that the team cuts to length (47 in is the stock length sold). **None of the vendors publishes a minimum overlap**, so it is a setting. Community rules of thumb are 6 to 8 in, or about 20% of the stage.

| Kit                               | Rigging                                                         | What it means for the build                                                                                             | Source                                                                                                                                                                                                                                                                                                       |
| --------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| WCP Belt-in-Tube block (WCP-2113) | Continuous, as teams have built it. The vendor does not say     | The belt turns on an idler inside each tube end. The belt block (1.5 in) and corner block (1.0 in) stack above the tube | [Product](https://wcproducts.com/products/elevator-components), [assembly](https://docs.wcproducts.com/welcome/system-and-structure/elevator-bearing-blocks/assembly-instructions/belt-in-tube-elevator-block), [Chief Delphi](https://www.chiefdelphi.com/t/wcp-2025-26-product-release-updates/504530/126) |
| SDS Billet Elevator Bearing Block | None included                                                   | Blocks and tube plugs, four blocks per stage. The team supplies the rigging                                             | [Product](https://www.swervedrivespecialties.com/products/billet-elevator-bearing-block)                                                                                                                                                                                                                     |
| Thrifty Elevator                  | Cascade: #25H chain to the first stage, Dyneema to the carriage | Blocks sit flush with the tube ends, "no vertical travel lost"                                                          | [Product](https://thethriftybot.com/products/thrifty-elevator-stage-kit)                                                                                                                                                                                                                                     |

Rigging theory: [FRCDesign.org](https://www.frcdesign.org/learning-course/stage2/2d/introduction/), [Game Manual 0](https://gm0.org/en/latest/docs/common-mechanisms/linear-motion-guide/rigging.html). Overlap rules of thumb: [Chief Delphi](https://www.chiefdelphi.com/t/minimum-elevator-overlap/484263).

The travel formula is derived from the geometry above, not taken from a vendor.
