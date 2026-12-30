"use client";

import { Button } from "@ui-sdk/react/button";
import type { CSSProperties } from "react";
import { areaTint, type Area, type Piece } from "../_lib/types";
import type { FilterId } from "../_three/view";
import { FILTERS } from "../_lib/filters";
import { Face } from "./icons";
import { Picture } from "./picture";
import { useShopNow, useTools } from "./shop-context";
import { SpinBlock } from "./spin-block";
import { VoteBar } from "./stance";
import { holds, many, nameOf, peopleCount, questions } from "../_lib/words";

/** The same places as in the 3D shop, as a plain page, for browsers that can't do 3D. */
export function PlainView({ area, filter }: { area: Area | null; filter: FilterId }) {
  return area ? <PlainRoom area={area} filter={filter} /> : <PlainFloor />;
}

const tinted = (area: Area) => ({ "--tint": areaTint(area)[0] }) as CSSProperties;

function PlainFloor() {
  const { data, family } = useShopNow();
  const { go } = useTools();
  return (
    <ul className="sw-flat">
      {data.areas.map((area) => {
        const roots = family.ideas(area.id);
        const open = roots.reduce((sum, root) => sum + questions(family.pile(root)), 0);
        return (
          <li key={area.id} style={tinted(area)}>
            <div className="sw-in">
              <h3>
                <Button className="sw-open" onClick={() => go({ kind: "area", id: area.id })}>
                  {area.name}
                </Button>
              </h3>
              <p>
                {roots.length === 0
                  ? "No ideas yet. Start the first one."
                  : `${many(roots.length, "idea")}, ${open ? many(open, "open question") : "no open questions"}`}
              </p>
              {roots.slice(0, 3).map(({ id, title }) => (
                <p key={id}>{title}</p>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** The picture that says most about an idea. */
function Cover({ pile }: { pile: Piece[] }) {
  const picture = pile.find((piece) => piece.picture);
  if (picture?.picture) return <Picture src={picture.picture} alt="" />;
  const block = pile.find((piece) => piece.block)?.block;
  if (block) return <SpinBlock block={block} />;
  const face = pile.find(({ kind }) => kind === "video" || kind === "onshape")?.kind;
  return face === "video" || face === "onshape" ? <Face kind={face} /> : null;
}

function PlainRoom({ area, filter }: { area: Area; filter: FilterId }) {
  const { family } = useShopNow();
  const { names, go } = useTools();
  const { fits } = FILTERS.find(({ id }) => id === filter) ?? FILTERS[0];
  return (
    <ul className="sw-flat">
      {family.ideas(area.id).filter((root) => fits(root, family)).map((root) => {
        const pile = family.pile(root);
        return (
          <li key={root.id}>
            <Cover pile={pile} />
            <div className="sw-in">
              <h3>
                <Button className="sw-open" onClick={() => go({ kind: "idea", id: root.id })}>
                  {root.title}
                </Button>
              </h3>
              <p>
                {nameOf(names, root.by)}, {peopleCount(root)}
              </p>
              <p>{holds(pile)}</p>
              <VoteBar piece={root} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}
