import { useEffect, useRef, useState } from "react";
import type { Reply } from "../_lib/types";
import { useTools } from "./shop-context";

/** Most agreed with first, then the oldest. Everyone sees the same order. */
const sortReplies = (replies: Reply[]) =>
  [...replies].sort((a, b) => b.votes.length - a.votes.length || a.at - b.at || a.id - b.id);

/** How long the order stays after you leave the list. Also gives a finger time for the next tap. */
const STILL_MS = 3_000;

/**
 * Replies in order, for a list with buttons. While the pointer or the keyboard is in the list nothing in it moves,
 * so the next press lands on the reply you meant. Give `still` to the list itself.
 * `few`: how many to show at first. What you just wrote comes on top of those, so you can see it arrived.
 */
export function useReplyList(replies: Reply[], few = Infinity) {
  const { me, openedAt } = useTools();
  const [held, setHeld] = useState<number[] | null>(null);
  const isOver = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const sorted = sortReplies(replies);
  // Replies that came in since then go to the end.
  const at = new Map(held?.map((id, index) => [id, index]));
  const list = held ? sorted.sort((a, b) => (at.get(a.id) ?? at.size) - (at.get(b.id) ?? at.size)) : sorted;
  const first = list.filter((reply, index) => index < few || (reply.by === me.id && reply.at > openedAt));

  const hold = () => {
    clearTimeout(timer.current);
    setHeld((before) => before ?? list.map(({ id }) => id));
  };
  const release = (box: Element) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!isOver.current && !box.matches(":focus-within")) setHeld(null);
    }, STILL_MS);
  };
  const still = {
    onPointerEnter: () => {
      isOver.current = true;
      hold();
    },
    onPointerLeave: ({ currentTarget }: { currentTarget: Element }) => {
      isOver.current = false;
      release(currentTarget);
    },
    onFocus: hold,
    onBlur: ({ currentTarget }: { currentTarget: Element }) => release(currentTarget),
  };
  return { list, first, still };
}
