"use client";

import { Button } from "@ui-sdk/react/button";
import type { CSSProperties } from "react";
import { areaTint, KINDS, type Piece } from "../_lib/types";
import { CardMenu } from "./card-menu";
import { FaceLink, SiteLink } from "./idea-card";
import { Picture } from "./picture";
import { AnyReply, Take } from "./replies";
import { useShopNow, useTools, type Making } from "./shop-context";
import { SpinBlock } from "./spin-block";
import { StanceVote, VoteBar } from "./stance";
import { TryBlock } from "./try-block";
import { useReplyList } from "./use-reply-list";
import { dateWord, momentWord, nameOf, stepOf } from "../_lib/words";

const STEPS = ["Idea", "Model", "Block"];
const BIGGER: [Making, string][] = [["note", "Note"], ["sketch", "Drawing"], ["link", "Link"]];
const FEW = 3;

/** Everything about one card, beside the map. */
export function IdeaPanel({ piece, onClose }: { piece: Piece; onClose(): void }) {
  const { family } = useShopNow();
  const { names, ask } = useTools();
  const { list: replies, first, still } = useReplyList(piece.replies, FEW);
  const step = stepOf(piece, family);
  const isFace = piece.kind === "video" || piece.kind === "onshape";

  return (
    <aside className="sw-panel" aria-label={piece.title}>
      <header>
        <p title={momentWord(piece.at)}>
          {KINDS[piece.kind]} by {nameOf(names, piece.by)}, {dateWord(piece.at)}
          {piece.editedAt !== null && ", edited"}
        </p>
        <CardMenu piece={piece} />
        <Button className="sw-plain" onClick={onClose}>
          Close
        </Button>
      </header>
      {piece.hidden && <span className="sw-tag self-start">Hidden. Only leads see this.</span>}
      <h2>{piece.title}</h2>
      {(piece.picture || piece.block || isFace) && (
        <div className="sw-media">
          {piece.picture ? (
            <a href={piece.picture} target="_blank" rel="noopener noreferrer" aria-label="Open the whole picture">
              <Picture src={piece.picture} alt={piece.kind === "sketch" ? "Drawing" : "Picture"} />
            </a>
          ) : piece.block ? (
            <SpinBlock block={piece.block} lively />
          ) : (
            isFace && <FaceLink piece={piece} />
          )}
        </div>
      )}
      {piece.block && <TryBlock block={piece.block} />}
      {piece.body && <p>{piece.body}</p>}
      {piece.url && (
        <p>
          <SiteLink url={piece.url} />
        </p>
      )}
      <ol className="sw-steps" aria-label={`This is at the ${STEPS[step].toLowerCase()} step`}>
        {STEPS.map((name, index) => (
          <li key={name} data-on={index <= step || undefined}>
            {name}
          </li>
        ))}
      </ol>
      <h3>What do you think?</h3>
      <VoteBar piece={piece} />
      <StanceVote pieceId={piece.id} title={piece.title} votes={piece.votes} />
      <AnyReply pieceId={piece.id} />
      {replies.length > 0 && (
        <ul className="sw-takes" {...still}>
          {first.map((reply) => (
            <Take key={reply.id} reply={reply} />
          ))}
        </ul>
      )}
      {replies.length > first.length && (
        <Button data-variant="solid" onClick={() => ask({ kind: "all-replies", pieceId: piece.id })}>
          See all {replies.length} replies
        </Button>
      )}
      <h3>Got something bigger?</h3>
      <div className="sw-row sw-build *:px-2!">
        {BIGGER.map(([kind, name]) => (
          <Button key={kind} onClick={() => ask({ kind, areaId: piece.areaId, from: piece })}>
            {name}
          </Button>
        ))}
        <Button onClick={() => ask({ kind: "block", piece })}>Block</Button>
      </div>
      <Chips title="Built on" pieces={piece.from.flatMap((id) => family.get(id) ?? [])} />
      <Chips title="Led to" pieces={family.kids(piece.id)} />
    </aside>
  );
}

function Chips({ title, pieces }: { title: string; pieces: Piece[] }) {
  const { data } = useShopNow();
  const { go } = useTools();
  if (pieces.length === 0) return null;
  return (
    <>
      <h3>{title}</h3>
      <div className="sw-chips">
        {pieces.map(({ id, title: name, areaId }) => {
          const area = data.areas.find((one) => one.id === areaId);
          return (
            <Button
              key={id}
              style={area && ({ "--c": areaTint(area)[0] } as CSSProperties)}
              onClick={() => go({ kind: "idea", id })}
            >
              {name}
            </Button>
          );
        })}
      </div>
    </>
  );
}
