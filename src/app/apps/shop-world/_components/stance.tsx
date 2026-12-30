"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import { memo, type CSSProperties } from "react";
import { isSecondTap } from "../_lib/taps";
import { crowd, STANCES, type Piece, type Stance } from "../_lib/types";
import { Names } from "./names";
import { useTools } from "./shop-context";

export function VoteBar({ piece }: { piece: Piece }) {
  if (crowd(piece) === 0) return null;
  return (
    <span className="sw-bar" aria-hidden="true">
      {piece.votes.map((list, index) => (
        <i key={STANCES[index]} hidden={list.length === 0} style={{ flex: list.length }} />
      ))}
    </span>
  );
}

const TINTS = ["var(--sw-yes)", "var(--sw-unsure)", "var(--sw-no)"];

/** One tap to vote, and who voted what underneath. */
export const StanceVote = memo(function StanceVote({
  pieceId, title, votes,
}: {
  pieceId: number;
  title: string;
  votes: Piece["votes"];
}) {
  const { me, actions } = useTools();
  return (
    <div className="sw-stance" role="group" aria-label={`Your vote on ${title}`}>
      {STANCES.map((name, index) => {
        const voters = votes[index];
        return (
          <div key={name} style={{ "--vote": TINTS[index] } as CSSProperties}>
            <Toggle
              pressed={voters.includes(me.id)}
              onPressedChange={(_, details) => {
                if (isSecondTap(`vote ${pieceId} ${index}`)) details.cancel();
                else void actions.vote(pieceId, index as Stance);
              }}
            >
              {name}
              <b>{voters.length}</b>
            </Toggle>
            <Names ids={voters} title={`${name}: ${voters.length}`} most={1} />
          </div>
        );
      })}
    </div>
  );
});
