import type { BlockSlot } from "../../_lib/blocks";
import type { Parts } from "./robot";

/** The robot as someone left it, so a look at an idea or the shop floor doesn't cost them their work. */
export type Visit = {
  parts: Parts;
  knobs: Record<string, number>;
  picked: BlockSlot | null;
  apart: number;
  /** Null until someone presses the button. */
  wantsRun: boolean | null;
};

/** One per shop, until the page is loaded again. */
const visits = new Map<number, Visit>();

export const lastVisit = (shopId: number) => visits.get(shopId);
export const keepVisit = (shopId: number, visit: Visit) => void visits.set(shopId, visit);
