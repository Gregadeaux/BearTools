"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { DialogDescription } from "@ui-sdk/react/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@ui-sdk/react/select";
import { useEffect, useState } from "react";
import { BLOCKS } from "../_lib/blocks";
import {
  LIMITS, REPLY_KINDS, type Area, type Piece, type Shop, type ShopData, type Target,
} from "../_lib/types";
import { Pad, PadForm } from "./pad";
import { QuickReply, REPLY_ORDER, sortReplies, Take } from "./replies";
import { useShopNow, useTools } from "./shop-context";
import { TextField } from "./text-field";
import { Trouble } from "./trouble";
import { useSending } from "./use-sending";
import { many, peopleCount } from "../_lib/words";

export function EditCardDialog({ piece, onClose }: { piece: Piece; onClose(): void }) {
  const { actions } = useTools();
  const [title, setTitle] = useState(piece.title);
  const [body, setBody] = useState(piece.body);
  const isChanged = title !== piece.title || body !== piece.body;

  const save = async () => {
    const saved = await actions.edit(piece, title.trim(), body.trim());
    if (saved) onClose();
    return saved !== null;
  };

  return (
    <Pad title="Edit your card" size="small" keep={isChanged} onClose={onClose}>
      <PadForm button="Save" onSend={save}>
        <TextField label="Name" required most={LIMITS.title} value={title} onChange={setTitle} />
        <TextField label="Say more, if you like" rows={4} most={LIMITS.body} value={body} onChange={setBody} />
      </PadForm>
    </Pad>
  );
}

type Why = { target: Target; what: string; onClose(): void };

/** For telling a lead about something, and for taking something away. */
export function WhyDialog({ kind, target, what, onClose }: Why & { kind: "flag" | "hide" }) {
  const { data } = useShopNow();
  const { actions, me } = useTools();
  const [why, setWhy] = useState("");
  const { by } =
    (target.kind === "piece"
      ? data.pieces.find(({ id }) => id === target.id)
      : data.pieces.flatMap(({ replies }) => replies).find(({ id }) => id === target.id)) ?? {};
  const isMine = by === me.id;
  const words =
    kind === "flag"
      ? {
          title: "Tell a lead",
          hint: "Leads will take a look. The person who made it won’t see who told them.",
          button: "Tell a lead",
        }
      : isMine
        ? { title: "Remove this?", hint: "It goes away for everyone. A lead can bring it back.", button: "Remove it" }
        : { title: "Hide this?", hint: "Only leads will still see it, and any lead can put it back.", button: "Hide it" };

  const save = async () => {
    const isDone = await actions[kind](target, why.trim());
    if (isDone) onClose();
    return isDone;
  };

  return (
    <Pad title={words.title} size="small" keep={why !== ""} onClose={onClose}>
      <DialogDescription>{words.hint}</DialogDescription>
      <p className="line-clamp-3 font-semibold">“{what}”</p>
      <PadForm button={words.button} onSend={save}>
        {!(isMine && kind === "hide") && (
          <TextField label="What’s wrong with it?" most={LIMITS.why} value={why} onChange={setWhy} />
        )}
      </PadForm>
    </Pad>
  );
}

const NO_BLOCK = "none";

export function BlockDialog({ piece, onClose }: { piece: Piece; onClose(): void }) {
  const { actions } = useTools();
  const [block, setBlock] = useState(piece.block ?? NO_BLOCK);

  const save = async () => {
    const saved = await actions.setBlock(piece, block === NO_BLOCK ? null : block);
    if (saved) onClose();
    return saved !== null;
  };
  const items = [
    { value: NO_BLOCK, label: "No block" },
    ...BLOCKS.map(({ id, name, group }) => ({ value: id as string, label: `${name} (${group})` })),
  ];

  return (
    <Pad title="Connect to a block" size="small" keep={block !== (piece.block ?? NO_BLOCK)} onClose={onClose}>
      <DialogDescription>
        The card then shows this block’s 3D model, and people can snap it onto a robot on the bench.
      </DialogDescription>
      <PadForm button="Save" onSend={save}>
        <Field>
          <FieldLabel>Block</FieldLabel>
          <Select items={items} value={block} onValueChange={(next) => next && setBlock(next)}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map(({ value, label }) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldDescription>New blocks come from a code change.</FieldDescription>
        </Field>
      </PadForm>
    </Pad>
  );
}

/** Starts a linked copy of a card in another shop. The original stays where it is. */
export function CarryDialog({ piece, onClose }: { piece: Piece; onClose(): void }) {
  const { shops, data } = useShopNow();
  const { actions, go } = useTools();
  const { busy, send } = useSending();
  const [places, setPlaces] = useState<{ shop: Shop; areas: Area[] }[] | "failed" | null>(null);
  const here = data.shop.id;

  useEffect(() => {
    let wanted = true;
    const others = shops.filter(({ id }) => id !== here);
    Promise.all(
      others.map(async (shop) => {
        const answer = await fetch(`/apps/shop-world/data/${shop.id}`);
        if (!answer.ok) throw new Error("No shop");
        return { shop, areas: ((await answer.json()) as ShopData).areas };
      }),
    ).then(
      (found) => wanted && setPlaces(found),
      () => wanted && setPlaces("failed"),
    );
    return () => {
      wanted = false;
    };
  }, [shops, here]);

  const carry = async (shop: Shop, area: Area) => {
    const copy = await actions.carry(piece, area.id);
    if (!copy) return false;
    onClose();
    go({ kind: "idea", id: copy.id }, shop.id);
    return true;
  };

  return (
    <Pad title="Use this in another shop" size="small" onClose={onClose}>
      <DialogDescription>It starts there as a new idea, linked back to “{piece.title}”.</DialogDescription>
      <Trouble busy={busy} />
      {places === null && <p>Looking for the other shops…</p>}
      {places === "failed" && <p>The other shops didn’t load. Close this and try again.</p>}
      {Array.isArray(places) &&
        (places.length === 0 ? (
          <p>There is no other shop yet.</p>
        ) : (
          places.map(({ shop, areas }) => (
            <section key={shop.id} className="grid gap-1.5">
              <h3>{shop.name}</h3>
              <div className="sw-row sw-build">
                {areas.map((area) => (
                  <Button key={area.id} disabled={busy} onClick={() => void send(() => carry(shop, area))}>
                    {area.name}
                  </Button>
                ))}
                {areas.length === 0 && <p>No subsystems yet.</p>}
              </div>
            </section>
          ))
        ))}
    </Pad>
  );
}

/** Everyone's replies to one card, side by side. */
export function AllReplies({ piece, onClose }: { piece: Piece; onClose(): void }) {
  const { family } = useShopNow();
  const replies = sortReplies(piece.replies);
  return (
    <Pad title={piece.title} size="all" onClose={onClose}>
      <div className="grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_auto_minmax(0,1fr)] gap-3">
        <p>
          {peopleCount(piece)} weighed in, with {many(replies.length, "reply", "replies")}
        </p>
        <Trouble />
        <div className="sw-cols">
          {REPLY_ORDER.map((kind) => {
            const list = replies.filter((reply) => reply.kind === kind);
            return (
              <section key={kind}>
                <h3>
                  {REPLY_KINDS[kind].many} <span>{list.length}</span>
                </h3>
                <QuickReply pieceId={piece.id} kind={kind} />
                <ul className="sw-takes">
                  {list.map((reply) => (
                    <Take
                      key={reply.id}
                      reply={reply}
                      full
                      onBoard={reply.cardId !== null && family.get(reply.cardId) !== undefined}
                    />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </Pad>
  );
}
