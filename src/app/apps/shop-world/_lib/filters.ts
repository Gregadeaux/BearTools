import type { Family } from "./ideas";
import { crowd, type Piece } from "./types";
import type { FilterId } from "../_three/view";
import { isModel, questions } from "./words";

/** The buttons in a room. The world uses the same ones to pick what hangs on its wall. */
export const FILTERS: { id: FilterId; name: string; fits(root: Piece, family: Family): boolean }[] = [
  { id: "all", name: "All ideas", fits: () => true },
  { id: "model", name: "Has a model", fits: (root, family) => family.pile(root).some(isModel) },
  { id: "stuck", name: "Needs answers", fits: (root, family) => questions(family.pile(root)) > 0 },
  { id: "fresh", name: "Few votes", fits: (root) => crowd(root) < 25 },
];
