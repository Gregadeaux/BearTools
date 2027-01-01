"use client";

import { PartMaker } from "@/components/printing/part-maker";
import { Stats } from "@/components/printing/stats";
import { createStore } from "@/lib/printing/store";
import { formatLength } from "@/lib/printing/units";
import { getSubsystems, sendToBearParts } from "../_actions";
import { spacers, thinnestWall } from "../_lib/spacer";
import { SpacerForm } from "./spacer-form";
import { SpacerPreview } from "./spacer-preview";

const store = createStore(spacers);

export function SpacerMaker() {
  return (
    <PartMaker
      kind={spacers}
      store={store}
      actions={{ getSubsystems, send: sendToBearParts }}
      form={(spacer, unit, onChange) => (
        <SpacerForm spacer={spacer} unit={unit} onChange={onChange} />
      )}
      preview={(spacer, unit, bad) => {
        const wall = thinnestWall(spacer).thickness;
        return (
          <>
            <SpacerPreview spacer={spacer} unit={unit} bad={bad} />
            <Stats
              items={[
                {
                  label: "Thinnest wall",
                  value: wall > 0 ? formatLength(wall, unit) : "None",
                  detail: wall > 0 && unit === "in" ? formatLength(wall, "mm") : undefined,
                  bad,
                },
                {
                  label: "Hole as printed",
                  value: formatLength(spacer.bore + spacer.clearance, unit),
                  detail: `${spacer.boreShape === "star" ? "Flat to flat" : "Diameter"}, with clearance`,
                },
              ]}
            />
          </>
        );
      }}
    />
  );
}
