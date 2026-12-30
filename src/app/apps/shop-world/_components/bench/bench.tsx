"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { getBlock, SLOT_ORDER, type Block, type BlockSlot } from "../../_lib/blocks";
import { family } from "../../_lib/ideas";
import { SHOP_WALLS, type Build, type Me, type Person, type Shop, type ShopData } from "../../_lib/types";
import { useCalm } from "../use-calm";
import { Builds } from "./builds";
import { Knob } from "./knob";
import { MakeBlock } from "./make-block";
import { cardOf, originOf } from "./origin";
import { firstRobot, readBuild, toBuildParts, type Parts } from "./robot";
import type { BenchScene, Verdict } from "./scene";
import { Shelf } from "./shelf";
import { Numbers, Origin, PickedBlock } from "./side";
import { useSingleTaps, useTaps } from "./use-taps";
import { broughtBlock, keepVisit, lastVisit, type Visit } from "./visit";

export type BenchProps = {
  shop: Shop;
  me: Me;
  data: ShopData;
  people: Map<number, Person>;
  onOpenIdea(pieceId: number): void;
  onClose(): void;
  /** A build was saved or changed here. The live stream tells everyone else. */
  onBuild(build: Build): void;
};

const firstOn = (parts: Parts) => (parts.middle ? "middle" : (SLOT_ORDER.find((slot) => parts[slot]) ?? null));

/** The Snap bench: put a robot together from blocks and see whether balls make it into the box. */
export function Bench(props: BenchProps) {
  // Every shop has its own robot on the bench, also when you go straight from one to the other.
  return <ShopBench key={props.shop.id} {...props} />;
}

function ShopBench({ shop, me, data, people, onOpenIdea, onClose, onBuild }: BenchProps) {
  const calm = useCalm();
  const [start] = useState((): Visit => {
    const robot = firstRobot(data.builds);
    const visit = lastVisit(shop.id) ?? { ...robot, picked: firstOn(robot.parts), apart: 0, wantsRun: null };
    const block = getBlock(broughtBlock(shop.id));
    // The rest of the robot stays as it was left.
    return block ? { ...visit, parts: { ...visit.parts, [block.slot]: block.id }, picked: block.slot } : visit;
  });
  const [parts, setParts] = useState<Parts>(start.parts);
  /** Every slider that was ever moved, so a block keeps its setting while it is off. */
  const [knobs, setKnobs] = useState<Record<string, number>>(start.knobs);
  const [picked, setPicked] = useState<BlockSlot | null>(start.picked);
  const [held, setHeld] = useState<BlockSlot | null>(null);
  const [wantsRun, setWantsRun] = useState(start.wantsRun);
  const [apart, setApart] = useState(start.apart);
  const [score, setScore] = useState(0);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [scene, setScene] = useState<BenchScene | null>(null);
  const [broken, setBroken] = useState(false);
  const host = useRef<HTMLDivElement>(null);

  const tap = useTaps();
  useSingleTaps();
  const running = wantsRun ?? !calm;
  const on = useMemo(() => toBuildParts(parts, knobs), [parts, knobs]);
  const kin = useMemo(() => family(data.pieces), [data.pieces]);
  const pickedId = picked ? parts[picked] : undefined;
  const steps = useMemo(() => (pickedId ? originOf(data, kin, pickedId) : []), [data, kin, pickedId]);

  function pick(slot: BlockSlot) {
    setPicked(slot);
    setHeld(slot);
  }
  function snap(id: string) {
    const block = getBlock(id);
    if (!block) return;
    setParts((was) => ({ ...was, [block.slot]: id }));
    pick(block.slot);
  }
  function takeOff(slot: BlockSlot) {
    const next = { ...parts };
    delete next[slot];
    setParts(next);
    setHeld(null);
    if (picked === slot || picked === null) setPicked(SLOT_ORDER.find((one) => next[one]) ?? null);
  }
  function load(build: Build) {
    const robot = readBuild(build);
    setParts(robot.parts);
    setKnobs((was) => ({ ...was, ...robot.knobs }));
    setPicked(firstOn(robot.parts));
    setHeld(null);
  }
  function noteOf(block: Block) {
    const card = cardOf(data, block.id);
    return (card && people.get(card.by)?.name) ?? `About ${block.pounds} lb`;
  }

  useEffect(() => {
    keepVisit(shop.id, { parts, knobs, picked, apart, wantsRun });
  }, [shop.id, parts, knobs, picked, apart, wantsRun]);

  const onPick = useEffectEvent(pick);
  const onSnap = useEffectEvent(snap);
  const onTakeOff = useEffectEvent(takeOff);
  const wall = SHOP_WALLS[shop.wall % SHOP_WALLS.length];

  useEffect(() => {
    let wanted = true;
    let made: BenchScene | null = null;
    void (async () => {
      try {
        const { createBench } = await import("./scene");
        if (!wanted || !host.current) return;
        made = await createBench(host.current, {
          wall, calm,
          onPick: (slot) => onPick(slot),
          onSnap: (id) => onSnap(id),
          onTakeOff: (slot) => onTakeOff(slot),
          onVerdict: setVerdict,
          onScore: setScore,
        });
        if (wanted) setScene(made);
        else made.dispose();
      } catch {
        // No WebGL, or the scene's code didn't load. The person is told, and the rest of the bench works.
        if (wanted) setBroken(true);
      }
    })();
    return () => {
      wanted = false;
      made?.dispose();
      setScene(null);
    };
  }, [wall, calm]);

  useEffect(() => {
    scene?.show({ parts: on, running, apart, held });
  }, [scene, on, running, apart, held]);

  return (
    // A short window, or one that is zoomed in far, scrolls as a whole, so the robot keeps enough room.
    <div className="relative grid size-full min-h-0 border-t-2 border-(--toolbox-ink) grid-cols-[252px_minmax(0,1fr)_300px] grid-rows-[minmax(0,1fr)] text-(--toolbox-ink) max-[980px]:grid-cols-[minmax(0,1fr)] max-[980px]:grid-rows-[minmax(0,1fr)_auto_minmax(0,34%)] [@media(max-width:979px)_and_(max-height:620px)]:grid-rows-[280px_max-content_max-content]! [@media(max-width:979px)_and_(max-height:620px)]:overflow-y-auto">
      {/* The page keeps a strip of 72 px above the bench for the breadcrumbs. This goes on the other end of it. */}
      <div className="absolute -top-[58px] right-3.5 max-[980px]:hidden">
        <MakeBlock />
      </div>
      <Shelf
        shop={shop}
        parts={parts}
        calm={calm}
        noteOf={noteOf}
        onTap={(block) => tap(block.id, () => (parts[block.slot] === block.id ? takeOff(block.slot) : snap(block.id)))}
        drag={{
          move: (id, x, y) => scene?.dragFromShelf(id, x, y),
          drop: () => scene?.drop(),
          cancel: () => scene?.cancelDrag(),
        }}
      />
      <section aria-label="Bench" className="relative min-w-0 overflow-hidden bg-(--toolbox-blue) max-[980px]:-order-1">
        <div ref={host} className="absolute inset-0" />
        <p
          role="status"
          data-tone={verdict?.tone}
          className="pointer-events-none absolute inset-x-3.5 top-3.5 z-5 mx-auto w-fit max-w-[calc(100%-28px)] rounded-xl border-2 border-(--toolbox-ink) bg-(--toolbox-card) px-3.5 py-2 leading-snug font-semibold empty:hidden data-[tone=bad]:bg-(--toolbox-coral) data-[tone=good]:bg-(--toolbox-gold)"
        >
          {broken ? "This browser can't show the 3D bench. Everything around it still works." : verdict?.text}
        </p>
        {!broken && (
          <div role="group" aria-label="Run and pull apart" className="sw-dock items-center">
            <Button data-variant="solid" onClick={() => tap("run", () => setWantsRun(!running))}>
              {running ? "Stop balls" : "Run balls"}
            </Button>
            <Field className="flex! flex-row! items-center gap-4! pr-5 pl-2.5">
              <FieldLabel className="whitespace-nowrap">Pull apart</FieldLabel>
              <Knob value={apart} onChange={setApart} className="w-[90px]! min-w-0! max-[980px]:w-[70px]!" />
            </Field>
          </div>
        )}
      </section>
      <section
        aria-label="This robot"
        className="flex min-w-0 flex-col gap-2.5 overflow-auto overscroll-contain border-(--toolbox-ink) bg-(--toolbox-card) px-3.5 py-3 max-[980px]:border-t-2 min-[981px]:border-l-2 [@media(max-width:979px)_and_(max-height:620px)]:overflow-visible"
      >
        <PickedBlock
          parts={parts}
          knobs={knobs}
          picked={picked}
          onPick={pick}
          onKnob={(id, value) => setKnobs((was) => ({ ...was, [id]: value }))}
          onTakeOff={(slot) => tap("take off", () => takeOff(slot))}
        />
        <Numbers parts={parts} score={score} />
        <Builds shopId={shop.id} me={me} people={people} builds={data.builds} flagged={data.flagged} on={on} onLoad={load} onBuild={onBuild} />
        {pickedId && <Origin steps={steps} areas={data.areas} people={people} onOpenIdea={onOpenIdea} />}
        <Button onClick={onClose} className="mt-auto flex-none">Back to the shop floor</Button>
      </section>
    </div>
  );
}
