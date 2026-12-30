"use client";

import { useCallback, useSyncExternalStore } from "react";
import type { Piece } from "../_lib/types";
import { shortName } from "../_lib/words";
import type { Bears } from "./bears";
import { IdeaMap } from "./idea-map";
import { IdeaPanel } from "./idea-panel";
import { useTools } from "./shop-context";

/** The third level: one idea, flat, with everything about it. */
export function IdeaPage({
  root, picked, bears, onPick,
}: {
  root: Piece;
  picked: Piece | null;
  bears: Bears;
  onPick(pieceId: number | null): void;
}) {
  return (
    <>
      <IdeaMap root={root} picked={picked} onPick={onPick} />
      <AlsoHere rootId={root.id} bears={bears} isAside={picked !== null} />
      {picked && <IdeaPanel key={picked.id} piece={picked} onClose={() => onPick(null)} />}
    </>
  );
}

function AlsoHere({ rootId, bears, isAside }: { rootId: number; bears: Bears; isAside: boolean }) {
  const { names, me } = useTools();
  const read = useCallback(() => bears.at(`idea:${rootId}`), [bears, rootId]);
  const here = useSyncExternalStore(bears.listen, read)
    .split(" ")
    .map(Number)
    .filter((id) => id && id !== me.id);
  if (here.length === 0) return null;
  return (
    <p className="sw-here" data-aside={isAside ? "" : undefined}>
      Also here: {here.map((id) => shortName(names, id)).join(", ")}
    </p>
  );
}
