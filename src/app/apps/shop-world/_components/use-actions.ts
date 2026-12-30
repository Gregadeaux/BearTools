import { useMemo } from "react";
import * as server from "../_actions";
import { ask as askServer } from "../_lib/ask";
import type { Piece, Result, Shop, ShopData, Stance, Target } from "../_lib/types";
import type { Actions } from "./shop-context";
import type { ShopChange } from "./shop-state";

type Needs = {
  me: number;
  isLead: boolean;
  /** The newest data. A function, because an answer can come back much later than the question. */
  latest(): ShopData | null;
  /** `shopId`: where it happened. Does nothing when you went to another shop since then. */
  apply(change: Extract<ShopChange, { type: "card" | "piece-gone" | "area" | "area-gone" | "flagged" }>, shopId: number): void;
  applyShops(edit: (shops: Shop[]) => Shop[]): void;
  /** How many times others changed a card since the page opened. */
  heardOf(pieceId: number): number;
  say(message: string): void;
  fail(message: string): void;
};

/** Calls the server, shows the answer right away, and says what went wrong when something did. */
export function useActions({ me, isLead, latest, apply, applyShops, heardOf, say, fail }: Needs): Actions {
  return useMemo(() => {
    async function ask<T>(question: Promise<Result<T>>): Promise<{ value: T } | null> {
      const answer = await askServer(question);
      if (answer.ok) return { value: answer.value };
      fail(answer.error);
      return null;
    }

    const here = () => latest()?.shop.id ?? 0;
    const now = (id: number) => latest()?.pieces.find((piece) => piece.id === id);
    const withReply = (id: number) => latest()?.pieces.find(({ replies }) => replies.some((one) => one.id === id));

    /** For a change of one card. The live stream says the same, so when it was quicker its version is the newer one. */
    async function changeCard(id: number, question: Promise<Result<Piece>>): Promise<Piece | null> {
      const [shopId, before] = [here(), heardOf(id)];
      const answer = await ask(question);
      if (!answer) return null;
      if (heardOf(id) === before) apply({ type: "card", piece: answer.value }, shopId);
      return answer.value;
    }

    async function newCard(question: Promise<Result<Piece>>): Promise<Piece | null> {
      const shopId = here();
      const answer = await ask(question);
      if (!answer) return null;
      if (shopId === here() && !now(answer.value.id)) apply({ type: "card", piece: answer.value }, shopId);
      return answer.value;
    }

    const flip = (list: number[], on: boolean) =>
      on ? [...list.filter((id) => id !== me), me] : list.filter((id) => id !== me);

    /** Votes show before the server has answered. When it says no, the old votes come back. */
    async function voteFast(piece: Piece, fast: Piece, question: Promise<Result<Piece>>) {
      const [shopId, before] = [here(), heardOf(piece.id)];
      apply({ type: "card", piece: fast }, shopId);
      const mine = now(piece.id);
      const saved = await changeCard(piece.id, question);
      if (!saved && heardOf(piece.id) === before && now(piece.id) === mine) apply({ type: "card", piece }, shopId);
    }

    /** What is hidden stays visible for leads, and disappears for everyone else. */
    function setHidden({ kind, id }: Target, hidden: boolean, shopId: number) {
      const isHit = (one: { id: number }) => one.id === id;
      const piece = kind === "piece" ? now(id) : withReply(id);
      if (!piece) return;
      const mark = <T extends object>(one: T): T & { hidden?: true } => ({ ...one, hidden: hidden || undefined });
      if (kind === "piece") {
        apply(hidden && !isLead ? { type: "piece-gone", id } : { type: "card", piece: mark(piece) }, shopId);
        return;
      }
      const replies =
        hidden && !isLead
          ? piece.replies.filter((one) => !isHit(one))
          : piece.replies.map((one) => (isHit(one) ? mark(one) : one));
      apply({ type: "card", piece: { ...piece, replies } }, shopId);
    }

    return {
      async vote(id, stance) {
        const piece = now(id);
        if (!piece) return;
        const next = piece.votes[stance].includes(me) ? null : stance;
        const votes = piece.votes.map((list, index) => flip(list, index === next)) as Piece["votes"];
        await voteFast(piece, { ...piece, votes }, server.setStance(id, next satisfies Stance | null));
      },
      async agree(replyId) {
        const piece = withReply(replyId);
        const reply = piece?.replies.find(({ id }) => id === replyId);
        if (!piece || !reply) return;
        const on = !reply.votes.includes(me);
        const replies = piece.replies.map((one) =>
          one === reply ? { ...one, votes: flip(one.votes, on) } : one,
        );
        await voteFast(piece, { ...piece, replies }, server.voteReply(replyId, on));
      },
      reply: (id, kind, body) => changeCard(id, server.addReply(id, kind, body)),
      async makeCard(replyId) {
        const shopId = here();
        const card = await newCard(server.replyToCard(replyId));
        const source = withReply(replyId);
        if (!card || !source) return;
        const replies = source.replies.map((one) => (one.id === replyId ? { ...one, cardId: card.id } : one));
        apply({ type: "card", piece: { ...source, replies } }, shopId);
      },
      add: (piece) => newCard(server.addPiece(piece)),
      edit: (piece, title, body) => changeCard(piece.id, server.editPiece(piece.id, { title, body })),
      setBlock: (piece, block) => changeCard(piece.id, server.setBlock(piece.id, block)),
      carry: async (piece, areaId) => (await ask(server.carryPiece(piece.id, areaId)))?.value ?? null,
      async hide(target, why) {
        const shopId = here();
        const done = await ask(server.hide(target, why));
        if (!done) return false;
        setHidden(target, true, shopId);
        return true;
      },
      async restore(target) {
        const shopId = here();
        if (await ask(server.restore(target))) setHidden(target, false, shopId);
      },
      async flag(target, why) {
        const shopId = here();
        const done = await ask(server.flag(target, why));
        if (!done) return false;
        say("Thanks. A lead will take a look.");
        const flagged = latest()?.flagged ?? [];
        if (!flagged.some(({ kind, id }) => kind === target.kind && id === target.id))
          apply({ type: "flagged", flagged: [...flagged, target] }, shopId);
        return true;
      },
      async addShop(name, season, areas) {
        return (await ask(server.addShop({ name, season, areas })))?.value ?? null;
      },
      async editShop(shop, input) {
        const done = await ask(server.editShop(shop.id, input));
        if (done) applyShops((all) => all.map((one) => (one.id === shop.id ? { ...one, ...input } : one)));
        return done !== null;
      },
      async archiveShop({ id }) {
        const done = await ask(server.archiveShop(id));
        if (done) applyShops((all) => all.filter((one) => one.id !== id));
        return done !== null;
      },
      async addArea(name) {
        const shopId = here();
        const done = await ask(server.addArea(shopId, name));
        if (done) apply({ type: "area", area: done.value }, done.value.shopId);
        return done !== null;
      },
      async editArea(area, name, tint) {
        const done = await ask(server.editArea(area.id, { name, tint }));
        if (done) apply({ type: "area", area: done.value }, done.value.shopId);
        return done !== null;
      },
      async archiveArea(area) {
        const done = await ask(server.archiveArea(area.id));
        if (done) apply({ type: "area-gone", id: area.id }, area.shopId);
        return done !== null;
      },
    };
  }, [me, isLead, latest, apply, applyShops, heardOf, say, fail]);
}
