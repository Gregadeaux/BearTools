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
export function keepVisit(shopId: number, visit: Visit) {
  visits.set(shopId, visit);
  brought.delete(shopId);
}

/** A block someone wants to try, from its card. It waits here until the bench opens. */
const brought = new Map<number, string>();

export const bringBlock = (shopId: number, block: string) => void brought.set(shopId, block);
export const broughtBlock = (shopId: number) => brought.get(shopId) ?? null;
