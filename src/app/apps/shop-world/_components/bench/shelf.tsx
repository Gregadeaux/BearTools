"use client";

import { Toggle } from "@ui-sdk/react/toggle";
import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { BLOCK_SLOTS, type Block } from "../../_lib/blocks";
import type { Shop } from "../../_lib/types";
import { BlockPicture } from "./block-picture";
import { MakeBlock } from "./make-block";
import { shelfFor, type Parts, type ShelfGroup } from "./robot";

export type ShelfDrag = {
  move(id: string, x: number, y: number): void;
  drop(): void;
  cancel(): void;
};

type Props = {
  shop: Shop;
  parts: Parts;
  calm: boolean;
  /** Whose idea a block was, or something else worth knowing about it. */
  noteOf(block: Block): string;
  onTap(block: Block): void;
  drag: ShelfDrag;
};

const HEADING = "text-[15px]! leading-snug! font-bold tracking-normal! max-[980px]:hidden";

/** Every block there is. Tap one to snap it on or off, or drag it onto the robot. */
export function Shelf({ shop, ...rest }: Props) {
  const { now, others } = shelfFor(shop);
  return (
    <section
      aria-label="Blocks"
      className="flex min-w-0 flex-col gap-2 overflow-auto overscroll-contain border-(--toolbox-ink) bg-(--toolbox-card) p-3.5 max-[980px]:flex-row max-[980px]:items-stretch max-[980px]:border-t-2 max-[980px]:px-3 max-[980px]:py-2.5 min-[981px]:border-r-2 [@media(max-width:979px)_and_(max-height:620px)]:overscroll-y-auto"
    >
      {now.length === 0 && (
        <p className="text-sm text-muted-foreground max-[980px]:w-44 max-[980px]:flex-none">
          No blocks for {shop.season} yet. Make the first one, or play with these.
        </p>
      )}
      <Groups groups={now} {...rest} />
      {others.length > 0 && (
        <p className="mt-2 border-t-2 border-(--toolbox-ink)/15 pt-3 text-sm text-muted-foreground first:mt-0 first:border-0 first:pt-0 max-[980px]:mt-0 max-[980px]:flex max-[980px]:w-24 max-[980px]:flex-none max-[980px]:items-center max-[980px]:border-t-0 max-[980px]:border-l-2 max-[980px]:py-0 max-[980px]:pl-3">
          From other seasons
        </p>
      )}
      <Groups groups={others} {...rest} />
      <div className="flex flex-none items-center min-[981px]:hidden">
        <MakeBlock />
      </div>
    </section>
  );
}

function Groups({ groups, ...rest }: { groups: ShelfGroup[] } & Omit<Props, "shop">) {
  return groups.map(({ name, blocks }) => (
    <div key={name} className="flex flex-none flex-col gap-2 not-first:mt-1.5 max-[980px]:mt-0! max-[980px]:flex-row">
      <h2 className={HEADING}>{name}</h2>
      {blocks.map((block) => (
        <Brick key={block.id} block={block} {...rest} />
      ))}
    </div>
  ));
}

function Brick({ block, parts, calm, noteOf, onTap, drag }: { block: Block } & Omit<Props, "shop">) {
  const [lively, setLively] = useState(false);
  const press = useRef<{ x: number; y: number; dragging: boolean } | null>(null);
  /** A drag ends with a click on the block it began on. That one isn't a tap. */
  const skipClick = useRef(false);

  function down(event: PointerEvent<HTMLElement>) {
    skipClick.current = false;
    if (event.button) return;
    press.current = { x: event.clientX, y: event.clientY, dragging: false };
    if (event.pointerType === "mouse") event.currentTarget.setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent<HTMLElement>) {
    const from = press.current;
    if (!from) return;
    if (!from.dragging) {
      if (Math.hypot(event.clientX - from.x, event.clientY - from.y) < 9) return;
      from.dragging = true;
      skipClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    drag.move(block.id, event.clientX, event.clientY);
  }
  function end(dropped: boolean) {
    const from = press.current;
    press.current = null;
    if (!from?.dragging) return;
    if (dropped) drag.drop();
    else drag.cancel();
  }

  return (
    <Toggle
      pressed={parts[block.slot] === block.id}
      onClick={(event) => {
        event.preventDefault();
        if (!skipClick.current) onTap(block);
        skipClick.current = false;
      }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      onPointerEnter={(event) => setLively(!calm && event.pointerType === "mouse")}
      onPointerLeave={() => setLively(false)}
      style={{ "--brick": BLOCK_SLOTS[block.slot].tint } as CSSProperties}
      className="flex-none cursor-grab [touch-action:pan-y] justify-start! gap-2.5! rounded-[13px]! border-2 border-(--toolbox-ink)! py-[5px]! pr-2! pl-[5px]! text-left text-[15px]! leading-tight whitespace-normal! select-none data-pressed:bg-(--toolbox-gold)/20! data-pressed:shadow-[0_0_0_3px_var(--toolbox-gold)] max-[980px]:[touch-action:pan-x] max-[980px]:whitespace-nowrap!"
    >
      <BlockPicture
        id={block.id}
        lively={lively}
        className="pointer-events-none block h-[62px] w-[86px] flex-none rounded-[9px] bg-(--brick) max-[980px]:h-[46px] max-[980px]:w-[62px]"
      />
      <span className="min-w-0">
        {block.name}
        <span className="block text-sm font-medium text-muted-foreground max-[980px]:hidden">{noteOf(block)}</span>
      </span>
    </Toggle>
  );
}
