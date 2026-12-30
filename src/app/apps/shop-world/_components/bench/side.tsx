"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { BLOCK_SLOTS, getBlock, SLOT_ORDER, type BlockSlot } from "../../_lib/blocks";
import { areaTint, type Area, type Person, type PersonId } from "../../_lib/types";
import { kindWord, nameOf } from "../../_lib/words";
import { Knob } from "./knob";
import type { Step } from "./origin";
import { knobOf, weigh, type Parts } from "./robot";

type KnobProps = {
  parts: Parts;
  knobs: Record<string, number>;
  picked: BlockSlot | null;
  onPick(slot: BlockSlot): void;
  onKnob(id: string, value: number): void;
  onTakeOff(slot: BlockSlot): void;
};

/** The block you picked, with its slider. */
export function PickedBlock({ parts, knobs, picked, onPick, onKnob, onTakeOff }: KnobProps) {
  const id = picked && parts[picked];
  const block = id ? getBlock(id) : undefined;
  const on = SLOT_ORDER.filter((slot) => getBlock(parts[slot] ?? null));

  if (!picked || !block)
    return (
      <section className="grid gap-2">
        <h2>Empty robot</h2>
        <p className="text-[15px]">Drag a block onto the base, or tap one on the shelf.</p>
      </section>
    );

  return (
    <section aria-label={block.name} className="grid gap-2">
      {on.length > 1 && (
        <ToggleGroup
          aria-label="Which block"
          value={[picked]}
          deselectable={false}
          onValueChange={([slot]) => {
            const next = on.find((one) => one === slot);
            if (next) onPick(next);
          }}
          className="flex!"
        >
          {on.map((slot) => (
            <Toggle key={slot} value={slot} className="min-h-9! flex-1 px-1! text-sm!">
              {BLOCK_SLOTS[slot].name}
            </Toggle>
          ))}
        </ToggleGroup>
      )}
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xl!">{block.name}</h2>
        <Button onClick={() => onTakeOff(picked)} className="min-h-9! flex-none px-2.5! text-sm!">Take it off</Button>
      </div>
      <Field className="gap-0.5!">
        <FieldLabel>{block.knob}</FieldLabel>
        <Knob key={block.id} value={knobOf(knobs, block.id)} onChange={(value) => onKnob(block.id, value)} />
        <p className="flex justify-between text-sm text-muted-foreground">
          <span>{block.ends[0]}</span>
          <span>{block.ends[1]}</span>
        </p>
      </Field>
    </section>
  );
}

export function Numbers({ parts, score }: { parts: Parts; score: number }) {
  const { pounds, motors } = weigh(parts);
  return (
    <section aria-label="This robot in numbers" className="grid gap-1">
      <dl className="grid grid-cols-3 gap-1.5">
        {[["pounds", pounds], ["motors", motors], ["in the box", score]].map(([name, value]) => (
          <div key={name} className="flex flex-col-reverse rounded-[10px] bg-muted px-2.5 py-1.5 text-sm leading-tight">
            <dt>{name}</dt>
            <dd className="text-[25px] leading-tight font-bold tracking-tight">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">Pounds and motors are rough guesses.</p>
    </section>
  );
}

type OriginProps = {
  steps: Step[];
  areas: Area[];
  people: Map<PersonId, Person>;
  onOpenIdea(pieceId: number): void;
};

/** The cards that led to this block. */
export function Origin({ steps, areas, people, onOpenIdea }: OriginProps) {
  return (
    <section aria-label="Where this block came from" className="grid gap-1.5">
      <h3 className="text-sm font-semibold tracking-normal! text-muted-foreground">Where this block came from</h3>
      {steps.length === 0 && (
        <p className="text-[15px]">No card in this shop leads to it yet. A lead can connect one from the card.</p>
      )}
      <ol className="grid gap-1.5">
        {steps.map(({ id, title, areaId, piece, far }) => {
          const area = areas.find((one) => one.id === areaId);
          return (
            <li key={id}>
              <Button
                onClick={() => onOpenIdea(id)}
                style={area && { backgroundColor: areaTint(area)[0] }}
                className="w-full min-h-11! flex-col! items-start! gap-0! rounded-[9px]! border-transparent! px-2.5! py-1.5! text-left text-[15px]! leading-tight font-normal! whitespace-normal! wrap-anywhere hover:border-(--toolbox-ink)!"
              >
                <span>{title}</span>
                <span className="text-sm text-(--toolbox-ink)/80">
                  {piece && `${nameOf(people, piece.by)}, ${kindWord(piece.kind)}`}
                  {far && `From ${far.shopName}, ${far.areaName}`}
                </span>
              </Button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
