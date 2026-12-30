import type { Piece } from "./types";

/** The cards of a shop, with the family relations between them worked out once. */
export type Family = {
  get(id: number): Piece | undefined;
  /** Cards built on this one. */
  kids(id: number): Piece[];
  /** The first card of the idea this card belongs to: walk back through what it was built on, inside its own subsystem. */
  root(piece: Piece): Piece;
  /** Every card of the idea that starts with this card, that card first. */
  pile(root: Piece): Piece[];
  /** The first cards of all ideas in a subsystem, most backed first. */
  ideas(areaId: number): Piece[];
};

export function family(pieces: Piece[]): Family {
  const byId = new Map(pieces.map((piece) => [piece.id, piece]));
  const kidsOf = new Map<number, Piece[]>();
  for (const piece of pieces)
    for (const from of piece.from) kidsOf.set(from, [...(kidsOf.get(from) ?? []), piece]);

  const root = (piece: Piece): Piece => {
    const seen = new Set([piece.id]);
    for (let at = piece; ; ) {
      const parent = at.from
        .map((id) => byId.get(id))
        .find((one) => one && one.areaId === piece.areaId && !seen.has(one.id));
      if (!parent) return at;
      seen.add(parent.id);
      at = parent;
    }
  };
  const roots = new Map(pieces.map((piece) => [piece.id, root(piece)]));
  const piles = new Map<number, Piece[]>();
  for (const piece of pieces) {
    const { id } = roots.get(piece.id)!;
    piles.set(id, piece.id === id ? [piece, ...(piles.get(id) ?? [])] : [...(piles.get(id) ?? []), piece]);
  }
  return {
    get: (id) => byId.get(id),
    kids: (id) => kidsOf.get(id) ?? [],
    root: (piece) => roots.get(piece.id) ?? piece,
    pile: (piece) => piles.get(piece.id) ?? [piece],
    ideas: (areaId) =>
      pieces
        .filter((piece) => piece.areaId === areaId && roots.get(piece.id) === piece)
        .sort((a, b) => b.votes[0].length - a.votes[0].length || b.at - a.at),
  };
}
