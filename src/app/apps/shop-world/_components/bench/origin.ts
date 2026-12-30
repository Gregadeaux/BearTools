import type { Family } from "../../_lib/ideas";
import type { FarPiece, Piece, ShopData } from "../../_lib/types";

export type Step = { id: number; title: string; areaId: number; piece: Piece | null; far: FarPiece | null };

/** The card a block was made from. When several cards name it, the one most people want built. */
export const cardOf = (data: ShopData, block: string): Piece | undefined =>
  data.pieces
    .filter((piece) => piece.block === block && !piece.hidden)
    .sort((a, b) => b.votes[0].length - a.votes[0].length || a.at - b.at)[0];

/** The cards a block grew from, oldest thought first, ending with its own card. */
export function originOf(data: ShopData, family: Family, block: string): Step[] {
  const last = cardOf(data, block);
  if (!last) return [];
  const steps: Step[] = [];
  const seen = new Set<number>();
  const visit = (id: number) => {
    if (seen.has(id)) return;
    seen.add(id);
    const piece = family.get(id) ?? null;
    const far = piece ? null : (data.far.find((one) => one.id === id) ?? null);
    const card = piece ?? far;
    if (!card || piece?.hidden) return;
    card.from.forEach(visit);
    steps.push({ id, title: card.title, areaId: card.areaId, piece, far });
  };
  visit(last.id);
  return steps;
}
