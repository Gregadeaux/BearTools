"use client";

import { PartMaker } from "@/components/printing/part-maker";
import { Stats } from "@/components/printing/stats";
import { createStore } from "@/lib/printing/store";
import { formatLength } from "@/lib/printing/units";
import { getSubsystems, sendToBearParts } from "../_actions";
import {
  flangeDiameter,
  outsideDiameter,
  pitchDiameter,
  pulleys,
  thinnestWall,
  totalHeight,
} from "../_lib/pulley";
import { PulleyForm } from "./pulley-form";
import { PulleyPreview } from "./pulley-preview";

const store = createStore(pulleys);

export function PulleyMaker() {
  return (
    <PartMaker
      kind={pulleys}
      store={store}
      actions={{ getSubsystems, send: sendToBearParts }}
      form={(pulley, unit, onChange) => (
        <PulleyForm pulley={pulley} unit={unit} onChange={onChange} />
      )}
      preview={(pulley, unit, bad) => {
        const wall = thinnestWall(pulley);
        const size = (label: string, mm: number) => ({
          label,
          value: formatLength(mm, unit),
          detail: unit === "in" ? formatLength(mm, "mm") : undefined,
        });
        return (
          <>
            <PulleyPreview pulley={pulley} unit={unit} />
            <Stats
              items={[
                size("Pitch diameter", pitchDiameter(pulley)),
                pulley.flanges === "none"
                  ? size("Outside diameter", outsideDiameter(pulley))
                  : size("Flange diameter", flangeDiameter(pulley)),
                size(pulley.boss ? "Height with boss" : "Height", totalHeight(pulley)),
                {
                  label: "Thinnest wall",
                  value: wall.thickness > 0 ? formatLength(wall.thickness, unit) : "None",
                  detail: wall.at === "boss" ? "At the boss" : "Between hole and teeth",
                  bad,
                },
              ]}
            />
          </>
        );
      }}
    />
  );
}
