import type { Family } from "../_lib/ideas";
import { areaTint, type Piece, type ReplyKind, type ShopData } from "../_lib/types";

/** A card from another subsystem or shop, shown small at the edge. */
export type NearCard = {
  id: number; title: string; place: string; tint: string; shopId: number; from: number[];
};
export type Box = { x: number; y: number; w: number; h: number };
export type Size = { w: number; h: number };
export type Line = { key: string; path: string; end: [x: number, y: number]; hot: boolean };

export const STAND = "stand";
export const replyKey = (kind: ReplyKind) => `replies-${kind}`;
export const cardKey = (id: number) => `card-${id}`;

const GAP = 44;
const COLUMN_GAP = 92;
const BUNCH = 400;
const BUNCH_GAP = 32;
const MOST_COLUMNS = 13;

export type IdeaMap = {
  root: Piece;
  /** The cards of the idea, one list per step away from the first card. */
  columns: Piece[][];
  near: NearCard[];
};

/** Where every card of an idea belongs: the first one left, each next step to its right, other rooms last. */
export function readIdea(root: Piece, data: ShopData, family: Family): IdeaMap {
  const pile = family.pile(root);
  const depth = new Map([[root.id, 0]]);
  for (let round = 0; round < pile.length; round += 1) {
    let changed = false;
    for (const piece of pile) {
      if (piece === root) continue;
      for (const from of piece.from) {
        const before = depth.get(from);
        if (before === undefined || before + 1 <= (depth.get(piece.id) ?? 0)) continue;
        // Two cards can be linked in a circle, which would push them away forever.
        depth.set(piece.id, Math.min(before + 1, MOST_COLUMNS - 1));
        changed = true;
      }
    }
    if (!changed) break;
  }
  const columns: Piece[][] = [];
  for (const piece of pile) (columns[depth.get(piece.id) ?? 1] ??= []).push(piece);

  const areas = new Map(data.areas.map((area) => [area.id, area]));
  const near = new Map<number, NearCard>();
  const addPiece = (piece: Piece | undefined) => {
    const area = piece && piece.areaId !== root.areaId && areas.get(piece.areaId);
    if (!area) return;
    const { id, title, from } = piece;
    near.set(id, { id, title, from, shopId: data.shop.id, place: area.name, tint: areaTint(area)[0] });
  };
  for (const piece of pile) {
    for (const id of piece.from) addPiece(family.get(id));
    for (const kid of family.kids(piece.id)) addPiece(kid);
    for (const far of data.far)
      if (piece.from.includes(far.id) || far.from.includes(piece.id))
        near.set(far.id, {
          id: far.id, title: far.title, from: far.from, shopId: far.shopId,
          place: `${far.shopName}, ${far.areaName}`, tint: "var(--toolbox-amber)",
        });
  }
  for (const { id } of pile) near.delete(id);
  return { root, columns: columns.filter(Boolean), near: [...near.values()] };
}

/** Turns the size of every box into its place. The numbers are the prototype's. */
export function placeBoxes({ root, columns, near }: IdeaMap, sizes: ReadonlyMap<string, Size>): Map<string, Box> {
  const size = (key: string): Size => sizes.get(key) ?? { w: 310, h: 0 };
  const boxes = new Map<string, Box>();
  const lists = [...columns, near].filter((list) => list.length > 0).map((list) => list.map(({ id }) => cardKey(id)));
  const heights = lists.map((keys) => keys.reduce((sum, key) => sum + size(key).h + GAP, -GAP));
  const tallest = Math.max(...heights);
  let x = 0;
  lists.forEach((keys, index) => {
    let y = index ? Math.max(0, (tallest - heights[index]) / 2) : 0;
    let widest = 0;
    for (const key of keys) {
      const { w, h } = size(key);
      boxes.set(key, { x, y, w, h });
      y += h + GAP;
      widest = Math.max(widest, w);
    }
    x += widest + COLUMN_GAP;
  });

  const first = boxes.get(cardKey(root.id))!;
  boxes.set(STAND, { x: 0, y: first.h + 56, w: BUNCH, h: size(STAND).h });
  // Replies start under the idea. The other columns only push them down where they would touch.
  const step = BUNCH + BUNCH_GAP;
  const under = [...boxes.values()]
    .filter((box) => box.x < 4 * step + 20 && box.x + box.w + 20 > step)
    .map((box) => box.y + box.h);
  const y = Math.max(first.h + 56, Math.max(0, ...under) + 64);
  (["add", "worry", "ask"] as const).forEach((kind, index) => {
    const key = replyKey(kind);
    boxes.set(key, { x: (index + 1) * step, y, w: BUNCH, h: size(key).h });
  });
  return boxes;
}

export function drawLines(
  { root, columns, near }: IdeaMap,
  boxes: Map<string, Box>,
  picked: number | null,
): Line[] {
  const lines = new Map<string, Line>();
  const draw = (from: string, to: string, hot: boolean) => {
    const a = boxes.get(from);
    const b = boxes.get(to);
    if (!a || !b) return;
    const key = `${from}-${to}`;
    const add = (x1: number, y1: number, c1: string, c2: string, x2: number, y2: number) =>
      lines.set(key, { key, path: `M${x1} ${y1}C${c1} ${c2} ${x2} ${y2}`, end: [x2, y2], hot });
    if (b.x >= a.x + a.w) {
      const x1 = a.x + a.w;
      const y1 = a.y + a.h * (b.y > a.y + a.h ? 0.8 : 0.5);
      const y2 = b.y + Math.min(64, b.h / 2);
      const bend = (b.x - x1) / 2;
      add(x1, y1, `${x1 + bend} ${y1}`, `${b.x - bend} ${y2}`, b.x, y2);
      return;
    }
    const isBelow = b.y > a.y;
    const x1 = a.x + a.w / 2;
    const x2 = b.x + b.w / 2;
    const y1 = isBelow ? a.y + a.h : a.y;
    const y2 = isBelow ? b.y : b.y + b.h;
    const bend = (y2 - y1) / 2;
    add(x1, y1, `${x1} ${y1 + bend}`, `${x2} ${y2 - bend}`, x2, y2);
  };

  const outside = new Set(near.map(({ id }) => id));
  const cards = [...columns.flat(), ...near];
  const shown = new Set(cards.map(({ id }) => id));
  for (const card of cards)
    for (const from of card.from) {
      if (!shown.has(from) || (outside.has(from) && outside.has(card.id))) continue;
      const hot = picked !== null && (from === picked || card.id === picked);
      // Cards from other rooms are on the right, also when this idea came from them.
      if (outside.has(from)) draw(cardKey(card.id), cardKey(from), hot);
      else draw(cardKey(from), cardKey(card.id), hot);
    }
  draw(cardKey(root.id), STAND, false);
  return [...lines.values()];
}
