import { useSyncExternalStore } from "react";
import { isObject, isSize, MAX_QUANTITY, type PartKind, type Row } from "./part";
import { PRINTERS } from "./printers";
import type { Unit } from "./units";

/** Everything worth keeping when the page is closed. Saved in this browser only. */
export type Saved<T> = {
  unit: Unit;
  printerId: string;
  /** Space between parts on the bed, in mm. */
  gap: number;
  rows: Row<T>[];
};

export type Store<T> = {
  useSaved: () => Saved<T>;
  save: (change: Partial<Saved<T>>) => void;
};

export const GAP = { min: 0.5, max: 20 };

/** Make one per app, outside any component. */
export function createStore<T>({ storageKey, read, inchesOnly }: PartKind<T>): Store<T> {
  const initial: Saved<T> = { unit: "in", printerId: "p1", gap: 2, rows: [] };
  let current: Saved<T> | null = null;
  const listeners = new Set<() => void>();

  /** Saved data can be old or edited by hand, so anything odd falls back to the default. */
  function parse(text: string | null): Saved<T> {
    let data: unknown;
    try {
      data = JSON.parse(text ?? "null");
    } catch {
      return initial;
    }
    if (!isObject(data)) return initial;
    const { printerId, gap } = data;
    const rows = Array.isArray(data.rows) ? data.rows : [];
    return {
      unit: data.unit === "mm" && !inchesOnly ? "mm" : "in",
      printerId: PRINTERS.find((printer) => printer.id === printerId)?.id ?? initial.printerId,
      gap: isSize(gap) ? Math.min(GAP.max, Math.max(GAP.min, gap)) : initial.gap,
      rows: rows.flatMap((row: unknown): Row<T>[] => {
        if (!isObject(row) || typeof row.id !== "string") return [];
        // Lists saved by the first Spacer Maker say "spacer".
        const part = read(row.part ?? row.spacer);
        if (!part || !isSize(row.quantity)) return [];
        const quantity = Math.min(MAX_QUANTITY, Math.max(1, Math.round(row.quantity)));
        return [{ id: row.id, part, quantity }];
      }),
    };
  }

  function snapshot(): Saved<T> {
    if (!current) {
      try {
        current = parse(localStorage.getItem(storageKey));
      } catch {
        current = initial;
      }
    }
    return current;
  }

  function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }

  return {
    useSaved: () => useSyncExternalStore(subscribe, snapshot, () => initial),
    save(change) {
      current = { ...snapshot(), ...change };
      try {
        localStorage.setItem(storageKey, JSON.stringify(current));
      } catch {
        // Storage can be full or blocked. The page still works until it is closed.
      }
      listeners.forEach((listener) => listener());
    },
  };
}
