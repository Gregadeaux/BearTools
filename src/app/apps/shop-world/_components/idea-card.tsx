"use client";

import { Button } from "@ui-sdk/react/button";
import { memo, type CSSProperties, type RefCallback } from "react";
import { openLink } from "../_lib/link";
import { NOTE_COLORS, type Piece } from "../_lib/types";
import { CardMenu } from "./card-menu";
import { Face } from "./icons";
import { cardKey, type NearCard } from "./map-layout";
import { Picture } from "./picture";
import { useTools } from "./shop-context";
import { SpinBlock } from "./spin-block";
import { VoteBar } from "./stance";
import { TryBlock } from "./try-block";
import { dateWord, kindWord, many, momentWord, nameOf, peopleCount } from "../_lib/words";

export const placeStyle = ({ x, y }: { x: number; y: number }) =>
  ({ "--x": `${x}px`, "--y": `${y}px` }) as CSSProperties;

/** Where a card is on the map, in plain numbers, so that a card that stays where it is isn't drawn again. */
export type Placed = { x: number; y: number; isReady: boolean; measure: RefCallback<HTMLElement> };

export function SiteLink({ url }: { url: string }) {
  const link = openLink(url);
  if (!link) return null;
  return (
    <a href={link.href} target="_blank" rel="noopener noreferrer">
      {link.words}
    </a>
  );
}

/** The play button or the sketch of a part, which opens the same page as the link below it. */
export function FaceLink({ piece: { kind, url } }: { piece: Piece }) {
  if (kind !== "video" && kind !== "onshape") return null;
  const link = url && openLink(url);
  if (!link) return <Face kind={kind} />;
  return (
    <a
      className="sw-face-link"
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      title={link.words}
      // The link in words is right after it.
      tabIndex={-1}
      aria-hidden="true"
      draggable={false}
    >
      <Face kind={kind} />
    </a>
  );
}

function CardFace({ piece, onPress }: { piece: Piece; onPress?(): void }) {
  if (piece.picture)
    return <Picture src={piece.picture} alt={piece.kind === "sketch" ? "Drawing" : "Picture"} />;
  if (piece.block) return <SpinBlock block={piece.block} onPress={onPress} />;
  return <FaceLink piece={piece} />;
}

/** One card on the map. `from` and `to` say where it sits in the story for people who can't see the lines. */
export const IdeaCard = memo(function IdeaCard({
  piece, first, picked, from, to, onPick, x, y, isReady, measure,
}: Placed & {
  piece: Piece;
  first: boolean;
  picked: boolean;
  from: string;
  to: string;
  onPick(pieceId: number): void;
}) {
  const { names } = useTools();
  const onOpen = () => onPick(piece.id);
  const { replies } = piece;

  return (
    <li
      ref={measure}
      data-key={cardKey(piece.id)}
      data-kind={piece.kind}
      data-first={first || undefined}
      data-picked={picked || undefined}
      data-waiting={!isReady || undefined}
      className={piece.hidden ? "sw-card sw-hidden" : "sw-card"}
      style={{ ...placeStyle({ x, y }), "--n": NOTE_COLORS[piece.color % NOTE_COLORS.length] } as CSSProperties}
    >
      <CardFace piece={piece} onPress={onOpen} />
      <div className="sw-in">
        <div className="flex items-start justify-between gap-2">
          <h3>
            {first ? (
              piece.title
            ) : (
              <Button className="sw-open" aria-pressed={picked} onClick={onOpen}>
                {piece.title}
              </Button>
            )}
          </h3>
          {first && <CardMenu piece={piece} />}
        </div>
        {piece.hidden && <span className="sw-tag">Hidden</span>}
        {piece.body && <p>{piece.body}</p>}
        {piece.url && (
          <p>
            <SiteLink url={piece.url} />
          </p>
        )}
        {first && piece.block && <TryBlock block={piece.block} />}
        <small>
          <span title={momentWord(piece.at)}>
            {nameOf(names, piece.by).split(" ")[0]}, {kindWord(piece.kind)}, {dateWord(piece.at)}
            {piece.editedAt !== null && ", edited"}
          </span>
          <span>
            {peopleCount(piece)}
            {replies.length > 0 && `, ${many(replies.length, "reply", "replies")}`}
          </span>
        </small>
        <VoteBar piece={piece} />
        {from && <span className="sr-only">Built on {from}.</span>}
        {to && <span className="sr-only">Led to {to}.</span>}
      </div>
    </li>
  );
});

/** A way to a linked card in another subsystem or shop. */
export const NearCardLink = memo(function NearCardLink({
  id, title, place, tint, shopId, x, y, isReady, measure,
}: Placed & Omit<NearCard, "from">) {
  const { go } = useTools();
  return (
    <li
      ref={measure}
      data-key={cardKey(id)}
      data-kind="near"
      data-waiting={!isReady || undefined}
      className="sw-card"
      style={{ ...placeStyle({ x, y }), "--n": tint } as CSSProperties}
    >
      <div className="sw-in">
        <small>{place}</small>
        <h3>
          <Button
            className="sw-open"
            aria-label={`Go to ${title}, in ${place}`}
            onClick={() => go({ kind: "idea", id }, shopId)}
          >
            {title}
          </Button>
        </h3>
      </div>
    </li>
  );
});
