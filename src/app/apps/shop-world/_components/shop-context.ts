import { createContext, use } from "react";
import type { Family } from "../_lib/ideas";
import type {
  Area, Kind, Me, Piece, ReplyKind, Shop, ShopData, Stance, Target,
} from "../_lib/types";
import type { ShopState } from "./shop-state";
import type { Spot } from "./spot";

export type NewPiece = {
  areaId: number; kind: Kind; title: string; body: string;
  url: string | null; picture: string | null; color: number; from: number[];
};

/** The kinds of card a person can make here. */
export type Making = "note" | "sketch" | "link" | "picture";

export type Asked =
  | { kind: "choose"; areaId: number }
  | { kind: Making; areaId: number; from: Piece | null }
  | { kind: "carry"; piece: Piece }
  | { kind: "edit-card"; piece: Piece }
  | { kind: "block"; piece: Piece }
  | { kind: "connect"; piece: Piece }
  | { kind: "flag" | "hide"; target: Target; what: string }
  | { kind: "all-replies"; pieceId: number }
  | { kind: "new-shop" }
  | { kind: "edit-shop" }
  | { kind: "archive-shop" }
  | { kind: "new-area" }
  | { kind: "edit-area"; area: Area }
  | { kind: "archive-area"; area: Area };

/**
 * What people can do. Each answers null when it didn't work, after saying why in a message,
 * so a form knows to keep what was typed.
 */
export type Actions = {
  vote(pieceId: number, stance: Stance): Promise<void>;
  reply(pieceId: number, kind: ReplyKind, body: string): Promise<Piece | null>;
  agree(replyId: number): Promise<void>;
  makeCard(replyId: number): Promise<void>;
  add(piece: NewPiece): Promise<Piece | null>;
  edit(piece: Piece, title: string, body: string): Promise<Piece | null>;
  /** The new card in the other shop. */
  carry(piece: Piece, areaId: number): Promise<Piece | null>;
  setBlock(piece: Piece, block: string | null): Promise<Piece | null>;
  hide(target: Target, why: string): Promise<boolean>;
  restore(target: Target): Promise<void>;
  flag(target: Target, why: string): Promise<boolean>;
  addShop(name: string, season: number | null, areas: string[]): Promise<Shop | null>;
  editShop(shop: Shop, input: { name: string; season: number | null; wall: number }): Promise<boolean>;
  archiveShop(shop: Shop): Promise<boolean>;
  addArea(name: string): Promise<boolean>;
  editArea(area: Area, name: string, tint: number): Promise<boolean>;
  archiveArea(area: Area): Promise<boolean>;
};

/** What stays the same while others vote and write, so a card that only uses this is left alone. */
export type Tools = {
  me: Me;
  names: ShopState["names"];
  /** What you told a lead about and nobody has looked at yet, as "reply 12". */
  flagged: ReadonlySet<string>;
  /** When this page was opened: your own replies since then are always in sight. */
  openedAt: number;
  actions: Actions;
  go(spot: Spot, shopId?: number): void;
  ask(asked: Asked): void;
  say(message: string): void;
  /** For what went wrong: an open dialog shows it itself. */
  fail(message: string): void;
};

/** The shop as it is now. Whoever uses this draws again with every change in the shop. */
export type ShopNow = { shops: Shop[]; data: ShopData; family: Family };

export const ToolsContext = createContext<Tools | null>(null);
export const ShopContext = createContext<ShopNow | null>(null);

const OUTSIDE = "This part of Shop World is outside of its context.";

export function useTools(): Tools {
  const tools = use(ToolsContext);
  if (!tools) throw new Error(OUTSIDE);
  return tools;
}

export function useShopNow(): ShopNow {
  const shop = use(ShopContext);
  if (!shop) throw new Error(OUTSIDE);
  return shop;
}
