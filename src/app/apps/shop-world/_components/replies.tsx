"use client";

import { Button } from "@ui-sdk/react/button";
import { Input } from "@ui-sdk/react/input";
import {
  SegmentedControl, SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { Toggle } from "@ui-sdk/react/toggle";
import { memo, useState, type FormEvent } from "react";
import { isSecondTap } from "../_lib/taps";
import { LIMITS, REPLY_KINDS, type Reply, type ReplyKind } from "../_lib/types";
import { ReplyMenu } from "./card-menu";
import { Names } from "./names";
import { useTools } from "./shop-context";
import { Room } from "./text-field";
import { useSending } from "./use-sending";
import { momentWord, nameOf, overWord } from "../_lib/words";

export const REPLY_ORDER = Object.keys(REPLY_KINDS) as ReplyKind[];

/** Most agreed with first, then the oldest. Everyone sees the same order. */
export const sortReplies = (replies: Reply[]) =>
  [...replies].sort((a, b) => b.votes.length - a.votes.length || a.at - b.at || a.id - b.id);

/** The first few, and what you just wrote wherever it ended up, so you can see it arrived. */
export function useFirstReplies(sorted: Reply[], few: number): Reply[] {
  const { me, openedAt } = useTools();
  return sorted.filter(({ by, at }, index) => index < few || (by === me.id && at > openedAt));
}

/** One reply. `onBoard`: the card that was made from it can be opened. */
export const Take = memo(function Take({
  reply, full = false, onBoard = false,
}: {
  reply: Reply;
  full?: boolean;
  onBoard?: boolean;
}) {
  const { me, names, actions, go } = useTools();
  const { busy, send } = useSending();
  const { cardId } = reply;
  const agreed = reply.votes.filter((id) => id !== reply.by);

  const makeCard = async () => {
    await actions.makeCard(reply.id);
    return false;
  };

  return (
    <li className={reply.hidden ? "sw-take sw-hidden" : "sw-take"} data-kind={reply.kind}>
      <p>
        {reply.hidden && <span className="sw-tag">Hidden</span>}{" "}
        {!full && <b>{REPLY_KINDS[reply.kind].one} </b>}
        {reply.body}
      </p>
      <div>
        <div className="sw-by">
          <span title={momentWord(reply.at)}>{nameOf(names, reply.by).split(" ")[0]}</span>
          <Names
            ids={agreed}
            title={`${agreed.length} agreed with ${nameOf(names, reply.by)}`}
            before="with "
            most={1}
          />
        </div>
        {full &&
          (cardId === null ? (
            <Button className="sw-plain" disabled={busy || reply.hidden} onClick={() => void send(makeCard)}>
              Make it a card
            </Button>
          ) : onBoard ? (
            <Button className="sw-plain" onClick={() => go({ kind: "idea", id: cardId })}>
              See its card
            </Button>
          ) : (
            <span className="sw-board">On the board</span>
          ))}
        <Toggle
          pressed={reply.votes.includes(me.id)}
          onPressedChange={(_, details) => {
            if (isSecondTap(`agree ${reply.id}`)) details.cancel();
            else void actions.agree(reply.id);
          }}
          aria-label={`Agree, ${reply.votes.length} so far`}
        >
          ▲ {reply.votes.length}
        </Toggle>
        <ReplyMenu reply={reply} />
      </div>
    </li>
  );
});

/** What was typed and not sent, so it is still there after closing a card or walking away. */
const drafts = new Map<string, string>();

/** The state of a form for one reply. */
function useReply(pieceId: number, form: string) {
  const { actions } = useTools();
  const key = `${pieceId} ${form}`;
  const [text, setShown] = useState(() => drafts.get(key) ?? "");
  const setText = (next: string) => {
    setShown(next);
    if (next) drafts.set(key, next);
    else drafts.delete(key);
  };
  const { busy, send } = useSending();
  const submit = (event: FormEvent, kind: ReplyKind) => {
    event.preventDefault();
    const body = text.trim();
    if (!body || overWord(body, LIMITS.reply)) return;
    void send(async () => {
      const saved = await actions.reply(pieceId, kind, body);
      if (saved) setText("");
      return false;
    });
  };
  const line = {
    value: text,
    onValueChange: setText,
    autoComplete: "off",
    "aria-invalid": overWord(text, LIMITS.reply) ? true : undefined,
  };
  return { line, busy, submit, room: <Room text={text} most={LIMITS.reply} /> };
}

/** A one-line form for one kind of reply. */
export function QuickReply({ pieceId, kind }: { pieceId: number; kind: ReplyKind }) {
  const { line, busy, submit, room } = useReply(pieceId, kind);
  const { one, prompt } = REPLY_KINDS[kind];
  return (
    <form onSubmit={(event) => submit(event, kind)}>
      <div className="sw-line">
        <Input aria-label={`New ${one.toLowerCase()}`} placeholder={prompt} {...line} />
        <Button type="submit" aria-busy={busy}>
          Add
        </Button>
      </div>
      {room}
    </form>
  );
}

/** One line, with a choice of kind first. */
export function AnyReply({ pieceId }: { pieceId: number }) {
  const { line, busy, submit, room } = useReply(pieceId, "any");
  const [kind, setKind] = useState<ReplyKind>("add");
  return (
    <form className="grid gap-1.5" onSubmit={(event) => submit(event, kind)}>
      <SegmentedControl
        className="sw-kinds"
        aria-label="Kind of reply"
        value={kind}
        onValueChange={(next) => setKind(next as ReplyKind)}
      >
        {REPLY_ORDER.map((id) => (
          <SegmentedControlItem key={id} value={id}>
            {REPLY_KINDS[id].one}
          </SegmentedControlItem>
        ))}
      </SegmentedControl>
      <div className="sw-line">
        <Input aria-label="Your reply" placeholder="One line is plenty" {...line} />
        <Button type="submit" aria-busy={busy}>
          Send
        </Button>
      </div>
      {room}
    </form>
  );
}
