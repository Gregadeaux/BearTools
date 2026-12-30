"use client";

import { Button } from "@ui-sdk/react/button";
import {
  memo, useCallback, useEffect, useMemo, useRef, useState, type FocusEvent, type MouseEvent,
} from "react";
import { flushSync } from "react-dom";
import { crowd, REPLY_KINDS, type Piece, type Reply, type ReplyKind } from "../_lib/types";
import { IdeaCard, NearCardLink, placeStyle, type Placed } from "./idea-card";
import {
  cardKey, drawLines, placeBoxes, readIdea, replyKey, STAND, type Line, type Size,
} from "./map-layout";
import { makeMapView, type MapView } from "./map-view";
import { QuickReply, REPLY_ORDER, Take } from "./replies";
import { useShopNow } from "./shop-context";
import { StanceVote, VoteBar } from "./stance";
import { useReplyList } from "./use-reply-list";

/** Remembers the size of every box on the map, and draws again before the next paint when one changes. */
function useSizes() {
  const [sizes, setSizes] = useState<ReadonlyMap<string, Size>>(new Map());
  const [watcher] = useState(() => {
    let known: ReadonlyMap<string, Size> = new Map();
    return new ResizeObserver((entries) => {
      const news = new Map<string, Size>();
      for (const { target } of entries) {
        if (!(target instanceof HTMLElement) || !target.dataset.key || !target.isConnected) continue;
        const [w, h, old] = [target.offsetWidth, target.offsetHeight, known.get(target.dataset.key)];
        if (old?.w !== w || old.h !== h) news.set(target.dataset.key, { w, h });
      }
      if (news.size === 0) return;
      known = new Map([...known, ...news]);
      flushSync(() => setSizes(known));
    });
  });
  const measure = useCallback(
    (box: HTMLElement | null) => {
      if (!box) return;
      watcher.observe(box);
      return () => watcher.unobserve(box);
    },
    [watcher],
  );
  return { sizes, measure };
}

const FEW = 4;
/** How much of the map the side panel covers, when it is beside it. */
const PANEL = 366;

const NO_LINES: Line[] = [];

/** The lines between cards. A vote doesn't move them, so then they are left alone. */
const Lines = memo(
  function Lines({ lines }: { lines: Line[] }) {
    return (
      <svg className="sw-lines" width="1" height="1" aria-hidden="true">
        {lines.map(({ key, path, end, hot }) => (
          <g key={key}>
            <path d={path} data-hot={hot || undefined} />
            <circle cx={end[0]} cy={end[1]} r="6" />
          </g>
        ))}
      </svg>
    );
  },
  (before, after) =>
    before.lines.length === after.lines.length &&
    before.lines.every(({ key, path, hot }, index) => {
      const next = after.lines[index];
      return key === next.key && path === next.path && hot === next.hot;
    }),
);

/** One idea with everything about it on one sheet. */
export function IdeaMap({
  root, picked, onPick,
}: {
  root: Piece;
  /** The card that is open in the side panel. */
  picked: Piece | null;
  /** Has to stay the same function, or every card is drawn again. */
  onPick(pieceId: number | null): void;
}) {
  const { data, family } = useShopNow();
  const frame = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const view = useRef<MapView>(null);
  const zoom = useRef<HTMLDivElement>(null);
  const isOpened = useRef(false);
  const { sizes, measure } = useSizes();

  const idea = useMemo(() => readIdea(root, data, family), [root, data, family]);
  const boxes = useMemo(() => placeBoxes(idea, sizes), [idea, sizes]);
  const lines = useMemo(() => drawLines(idea, boxes, picked?.id ?? null), [idea, boxes, picked]);
  const isReady = [...boxes.values()].every(({ h }) => h > 0);
  const pickedKey = picked && cardKey(picked.id);

  useEffect(() => {
    if (!frame.current || !sheet.current) return;
    const made = makeMapView(frame.current, sheet.current);
    view.current = made;
    return () => made.dispose();
  }, []);

  const room = () => (picked && (frame.current?.clientWidth ?? 0) > 720 ? PANEL : 0);

  useEffect(() => {
    if (!isReady || isOpened.current) return;
    isOpened.current = true;
    // The buttons for zooming, or the bar with everything to add, whichever is higher.
    const bottom = frame.current!.getBoundingClientRect().bottom;
    const covered = bottom - zoom.current!.getBoundingClientRect().top;
    view.current?.open(boxes, [boxes.get(cardKey(root.id))!, boxes.get(STAND)!], covered + 10);
  }, [isReady, boxes, root.id]);

  const pickedBox = pickedKey ? boxes.get(pickedKey) : undefined;
  const revealed = useRef<string | null>(null);
  useEffect(() => {
    if (!isReady || revealed.current === pickedKey) return;
    revealed.current = pickedKey;
    if (pickedBox) view.current?.reveal(pickedBox, (frame.current?.clientWidth ?? 0) > 720 ? PANEL : 0);
  }, [isReady, pickedKey, pickedBox]);

  const showFocused = (event: FocusEvent) => {
    const key = event.target.closest<HTMLElement>("[data-key]")?.dataset.key;
    const box = key && boxes.get(key);
    if (box && event.target.matches(":focus-visible")) view.current?.reveal(box, room());
  };
  const pressSheet = ({ target }: MouseEvent) => {
    if (target instanceof Element && !target.closest("[data-key]")) onPick(null);
  };

  const place = (key: string) => {
    const { x, y, h } = boxes.get(key) ?? { x: 0, y: 0, h: 0 };
    return { x, y, isReady: h > 0 };
  };
  const titles = (list: (Piece | undefined)[]) => list.flatMap((one) => (one ? [one.title] : [])).join(", ");
  const onBoard = root.replies.flatMap(({ cardId }) => (cardId !== null && family.get(cardId) ? [cardId] : [])).join(" ");

  return (
    <>
      <section
        ref={frame}
        className="sw-map"
        aria-label={`Everything about ${root.title}`}
        onFocus={showFocused}
        onClick={pressSheet}
      >
        <div ref={sheet} className="sw-land">
          <Lines lines={isReady ? lines : NO_LINES} />
          <ul aria-label="Cards" className="contents">
            {idea.columns.flat().map((piece) => (
              <IdeaCard
                key={piece.id}
                {...place(cardKey(piece.id))}
                measure={measure}
                piece={piece}
                first={piece.id === root.id}
                picked={piece.id === picked?.id}
                from={titles(piece.from.map(family.get))}
                to={titles(family.kids(piece.id))}
                onPick={onPick}
              />
            ))}
            {idea.near.map(({ id, title, place: where, tint, shopId }) => (
              <NearCardLink
                key={id}
                {...place(cardKey(id))}
                measure={measure}
                id={id}
                title={title}
                place={where}
                tint={tint}
                shopId={shopId}
              />
            ))}
          </ul>
          <section
            ref={measure}
            data-key={STAND}
            data-waiting={!sizes.has(STAND) || undefined}
            className="sw-bunch"
            style={placeStyle(place(STAND))}
          >
            <h3>
              Where people stand <span>{crowd(root)}</span>
            </h3>
            <VoteBar piece={root} />
            <StanceVote pieceId={root.id} title={root.title} votes={root.votes} />
          </section>
          {REPLY_ORDER.map((kind) => (
            <ReplyColumn
              key={kind}
              {...place(replyKey(kind))}
              measure={measure}
              pieceId={root.id}
              kind={kind}
              replies={root.replies.filter((reply) => reply.kind === kind)}
              onBoard={onBoard}
            />
          ))}
        </div>
      </section>
      <div ref={zoom} className="sw-zoom">
        <Button aria-label="Zoom in" onClick={() => view.current?.zoom(1.3)}>
          +
        </Button>
        <Button aria-label="Zoom out" onClick={() => view.current?.zoom(0.77)}>
          −
        </Button>
        <Button onClick={() => view.current?.fit(boxes.values(), room())}>See it all</Button>
      </div>
    </>
  );
}

/** Every reply of one kind to the first card. `onBoard`: the cards made from replies that can be opened. */
const ReplyColumn = memo(function ReplyColumn({
  pieceId, kind, replies, onBoard, x, y, isReady, measure,
}: Placed & { pieceId: number; kind: ReplyKind; replies: Reply[]; onBoard: string }) {
  const [isOpen, setOpen] = useState(false);
  const { list, first, still } = useReplyList(replies, FEW);
  const cards = onBoard.split(" ");
  return (
    <section
      ref={measure}
      data-key={replyKey(kind)}
      data-waiting={!isReady || undefined}
      className="sw-bunch"
      style={placeStyle({ x, y })}
    >
      <h3>
        {REPLY_KINDS[kind].many} <span>{list.length}</span>
      </h3>
      <QuickReply pieceId={pieceId} kind={kind} />
      {list.length > 0 && (
        <ul className="sw-takes" {...still}>
          {(isOpen ? list : first).map((reply) => (
            <Take key={reply.id} reply={reply} full onBoard={cards.includes(String(reply.cardId))} />
          ))}
        </ul>
      )}
      {list.length > first.length && (
        <Button onClick={() => setOpen(!isOpen)}>{isOpen ? "Show fewer" : `Show all ${list.length}`}</Button>
      )}
    </section>
  );
}, ({ replies: before, ...old }, { replies: after, ...next }) =>
  before.length === after.length &&
  before.every((reply, index) => reply === after[index]) &&
  (Object.keys(next) as (keyof typeof next)[]).every((key) => old[key] === next[key]));
