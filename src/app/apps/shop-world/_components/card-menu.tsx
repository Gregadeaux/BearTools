"use client";

import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import type { Piece, Reply } from "../_lib/types";
import { MoreIcon } from "./icons";
import { useTools } from "./shop-context";

type Item = { name: string; run?(): void };

/** What can be done with a card or a reply. Something without a `run` only tells you something. */
function MoreMenu({ label, items }: { label: string; items: Item[] }) {
  return (
    <Menu onAction={(value) => items.find(({ name }) => name === value)?.run?.()}>
      <MenuTrigger className="sw-more" aria-label={label}>
        <MoreIcon />
      </MenuTrigger>
      <MenuContent align="end">
        {items.map(({ name, run }) => (
          <MenuItem key={name} value={name} disabled={!run}>
            {name}
          </MenuItem>
        ))}
      </MenuContent>
    </Menu>
  );
}

const TOLD: Item = { name: "You told a lead" };

export function CardMenu({ piece }: { piece: Piece }) {
  const { me, ask, actions, flagged } = useTools();
  const isMine = piece.by === me.id;
  const target = { kind: "piece" as const, id: piece.id };
  const what = piece.title;
  const items: Item[] = [
    isMine && !piece.hidden && { name: "Edit", run: () => ask({ kind: "edit-card", piece }) },
    isMine && !piece.hidden && { name: "Remove", run: () => ask({ kind: "hide", target, what }) },
    !piece.hidden && { name: "Use in another shop", run: () => ask({ kind: "carry", piece }) },
    !isMine && !me.isLead &&
      (flagged.has(`piece ${piece.id}`) ? TOLD : { name: "Tell a lead", run: () => ask({ kind: "flag", target, what }) }),
    me.isLead && { name: "Connect to a block", run: () => ask({ kind: "connect", piece }) },
    me.isLead && !isMine && !piece.hidden && { name: "Hide", run: () => ask({ kind: "hide", target, what }) },
    me.isLead && piece.hidden && { name: "Put it back", run: () => void actions.restore(target) },
  ].filter((item) => item !== false && item !== undefined);
  return <MoreMenu label={`More for ${what}`} items={items} />;
}

export function ReplyMenu({ reply }: { reply: Reply }) {
  const { me, ask, actions, flagged } = useTools();
  const isMine = reply.by === me.id;
  const target = { kind: "reply" as const, id: reply.id };
  const what = reply.body;
  const remove = () => ask({ kind: "hide", target, what });
  const item: Item = reply.hidden
    ? { name: "Put it back", run: () => void actions.restore(target) }
    : isMine
      ? { name: "Remove", run: remove }
      : me.isLead
        ? { name: "Hide", run: remove }
        : flagged.has(`reply ${reply.id}`)
          ? TOLD
          : { name: "Tell a lead", run: () => ask({ kind: "flag", target, what }) };
  return <MoreMenu label={`More for the reply “${what}”`} items={[item]} />;
}
