"use client";

import { Button } from "@ui-sdk/react/button";
import { Toggle } from "@ui-sdk/react/toggle";
import { memo } from "react";
import type { Area, Piece } from "../_lib/types";
import type { FilterId } from "../_three/view";
import { MAKING } from "./add-dialogs";
import { FILTERS } from "../_lib/filters";
import { watchEdges } from "./edges";
import { useShopNow, useTools } from "./shop-context";

export function FloorDock() {
  const { data, family } = useShopNow();
  const { me, go, ask } = useTools();
  return (
    <nav ref={watchEdges} className="sw-dock" aria-label="Where to go">
      {data.areas.map(({ id, name }) => (
        <Button key={id} onClick={() => go({ kind: "area", id })}>
          <span>
            {name}
            <b>{family.ideas(id).length}</b>
          </span>
        </Button>
      ))}
      <Button onClick={() => go({ kind: "dressing" })}>Dressing room</Button>
      <Button onClick={() => go({ kind: "bench" })}>Snap bench</Button>
      {me.isLead && <Button onClick={() => ask({ kind: "new-area" })}>Add subsystem</Button>}
    </nav>
  );
}

export function RoomDock({
  area, filter, onFilter,
}: {
  area: Area;
  filter: FilterId;
  onFilter(filter: FilterId): void;
}) {
  const { family } = useShopNow();
  const { ask } = useTools();
  const roots = family.ideas(area.id);
  return (
    <div ref={watchEdges} className="sw-dock" role="group" aria-label="What to show">
      {FILTERS.map(({ id, name, fits }) => (
        <Toggle
          key={id}
          pressed={id === filter}
          onPressedChange={(next, details) => (next ? onFilter(id) : details.cancel())}
        >
          <span>
            {name}
            <b>{roots.filter((root) => fits(root, family)).length}</b>
          </span>
        </Toggle>
      ))}
      <Button data-variant="solid" onClick={() => ask({ kind: "choose", areaId: area.id })}>
        Add idea
      </Button>
    </div>
  );
}

/** What gets added here is built on the idea, also while one of its cards is open. That card has its own buttons. */
export const IdeaDock = memo(function IdeaDock({ root, canCarry }: { root: Piece; canCarry: boolean }) {
  const { ask } = useTools();
  return (
    <div ref={watchEdges} className="sw-dock" role="group" aria-label={`Build on ${root.title}`}>
      {MAKING.map(([kind, name]) => (
        <Button key={kind} onClick={() => ask({ kind, areaId: root.areaId, from: root })}>
          {name}
        </Button>
      ))}
      <Button onClick={() => ask({ kind: "block", piece: root })}>Block</Button>
      {canCarry && (
        <Button onClick={() => ask({ kind: "carry", piece: root })}>Use in another shop</Button>
      )}
    </div>
  );
});
