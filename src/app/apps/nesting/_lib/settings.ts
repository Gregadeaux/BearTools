import { useSyncExternalStore } from "react";
import type { Unit } from "@/lib/printing/units";
import type { Turning } from "./job";

/** The machine and the sheet. Remembered in this browser, because a shop rarely changes them. */

export type Machine = "laser" | "cnc";

/** All lengths in millimetres. NaN while a field isn't filled in. */
export type Settings = {
  unit: Unit;
  machine: Machine;
  length: number;
  width: number;
  turning: Turning;
  useHoles: boolean;
  drawSheet: boolean;
  laserMargin: number;
  laserGap: number;
  kerf: number;
  shareCuts: boolean;
  cncMargin: number;
  tool: number;
  /** Added to the tool's diameter. */
  cncGap: number;
};

const INCH = 25.4;
const KEY = "beartools-nesting";

export const DEFAULTS: Settings = {
  unit: "in",
  machine: "laser",
  length: 48 * INCH,
  width: 24 * INCH,
  turning: "any",
  useHoles: true,
  drawSheet: false,
  laserMargin: 0.25 * INCH,
  laserGap: 0.1 * INCH,
  kerf: 0,
  shareCuts: true,
  cncMargin: 0.5 * INCH,
  tool: 4,
  cncGap: 1,
};

/** Saved settings can be old or edited by hand, so anything odd falls back to the default. */
function read(text: string | null): Settings {
  let data: Record<string, unknown>;
  try {
    data = Object(JSON.parse(text ?? "{}"));
  } catch {
    return DEFAULTS;
  }
  const size = (key: keyof Settings) => {
    const value = data[key];
    return typeof value === "number" && value >= 0 && value < 100_000 ? value : (DEFAULTS[key] as number);
  };
  const flag = (key: keyof Settings) => (typeof data[key] === "boolean" ? data[key] : (DEFAULTS[key] as boolean));
  return {
    unit: data.unit === "mm" ? "mm" : "in",
    machine: data.machine === "cnc" ? "cnc" : "laser",
    turning: data.turning === "quarter" || data.turning === "half" ? data.turning : "any",
    length: size("length"),
    width: size("width"),
    laserMargin: size("laserMargin"),
    laserGap: size("laserGap"),
    kerf: size("kerf"),
    cncMargin: size("cncMargin"),
    tool: size("tool"),
    cncGap: size("cncGap"),
    useHoles: flag("useHoles"),
    drawSheet: flag("drawSheet"),
    shareCuts: flag("shareCuts"),
  };
}

let current: Settings | null = null;
const listeners = new Set<() => void>();

function snapshot(): Settings {
  if (!current) {
    try {
      current = read(localStorage.getItem(KEY));
    } catch {
      current = DEFAULTS;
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

export const useSettings = () => useSyncExternalStore(subscribe, snapshot, () => DEFAULTS);

export function saveSettings(change: Partial<Settings>) {
  current = { ...snapshot(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked. The page still works until it is closed.
  }
  listeners.forEach((listener) => listener());
}

/** What is wrong with the sizes, in words, or null. */
export function settingsProblem(s: Settings): string | null {
  const laser = s.machine === "laser";
  const used = [s.length, s.width, ...(laser ? [s.laserMargin, s.laserGap, s.kerf] : [s.cncMargin, s.tool, s.cncGap])];
  if (!used.every(Number.isFinite)) return "Fill in all the sizes to see the nest.";
  if (!laser && s.tool <= 0) return "Enter the diameter of the tool.";
  if (laser && s.kerf > 5) return "That cut is too wide for a laser. Check the cut width.";
  const margin = 2 * (laser ? s.laserMargin : s.cncMargin);
  if (Math.min(s.length, s.width) - margin < 5) return "There is no room on this sheet. Check its size and margin.";
  return null;
}
