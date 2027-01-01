import { useSyncExternalStore } from "react";
import type { Row } from "./nest";
import { PRINTERS } from "./printers";
import { isObject, isSize, MAX_QUANTITY, readSpacer } from "./spacer";
import type { Unit } from "./units";

/** Everything worth keeping when the page is closed. Saved in this browser only. */
export type Saved = {
  unit: Unit;
  printerId: string;
  /** Space between parts on the bed, in mm. */
  gap: number;
  rows: Row[];
};

export const GAP = { min: 0.5, max: 20 };
const KEY = "beartools-spacers";
const INITIAL: Saved = { unit: "in", printerId: "p1", gap: 2, rows: [] };

let current: Saved | null = null;
const listeners = new Set<() => void>();

/** Saved data can be old or edited by hand, so anything odd falls back to the default. */
function parse(text: string | null): Saved {
  let data: unknown;
  try {
    data = JSON.parse(text ?? "null");
  } catch {
    return INITIAL;
  }
  if (!isObject(data)) return INITIAL;
  const rows = Array.isArray(data.rows) ? data.rows : [];
  return {
    unit: data.unit === "mm" ? "mm" : "in",
    printerId:
      PRINTERS.find((printer) => printer.id === (data as Record<string, unknown>).printerId)?.id ??
      INITIAL.printerId,
    gap: isSize(data.gap)
      ? Math.min(GAP.max, Math.max(GAP.min, data.gap))
      : INITIAL.gap,
    rows: rows.flatMap((row: unknown): Row[] => {
      if (!isObject(row) || typeof row.id !== "string") return [];
      const spacer = readSpacer(row.spacer);
      if (!spacer || !isSize(row.quantity)) return [];
      const quantity = Math.min(MAX_QUANTITY, Math.max(1, Math.round(row.quantity)));
      return [{ id: row.id, spacer, quantity }];
    }),
  };
}

function snapshot(): Saved {
  if (!current) {
    try {
      current = parse(localStorage.getItem(KEY));
    } catch {
      current = INITIAL;
    }
  }
  return current;
}

export function save(change: Partial<Saved>) {
  current = { ...snapshot(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked. The page still works until it is closed.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useSaved(): Saved {
  return useSyncExternalStore(subscribe, snapshot, () => INITIAL);
}
