// What a driver sets to taste, and what they drove last. Saved in this browser only.
import { useSyncExternalStore } from "react";
import { STATIONS, type StationId } from "./field";
import { clamp } from "./math";
import { findScenario, LEVELS, SCENARIOS, type Level } from "./scenarios";

export type Settings = {
  scenario: string;
  level: Level;
  station: StationId;
  /** How much the view closes in on a robot that is far away, 0 to 1. */
  zoom: number;
  /** Null follows what the device says about reduced motion. */
  steady: boolean | null;
  /** The left stick turns and the right one drives. */
  swap: boolean;
};

const KEY = "training-sim";
const INITIAL: Settings = {
  scenario: SCENARIOS[0].id, level: "rookie", station: "2", zoom: 0.6, steady: null, swap: false,
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const between = (value: unknown, { min, max }: { min: number; max: number }, otherwise: number) =>
  typeof value === "number" && Number.isFinite(value) ? clamp(value, min, max) : otherwise;
const oneOf = <T extends string>(value: unknown, all: readonly T[], otherwise: T) =>
  all.find((one) => one === value) ?? otherwise;

/** Saved settings can be old or edited by hand, so anything odd falls back to the default. */
function parse(text: string | null): Settings {
  let data: unknown;
  try {
    data = JSON.parse(text ?? "null");
  } catch {
    return INITIAL;
  }
  if (!isObject(data)) return INITIAL;
  return {
    scenario: findScenario(String(data.scenario))?.id ?? INITIAL.scenario,
    level: oneOf(data.level, Object.keys(LEVELS) as Level[], INITIAL.level),
    station: oneOf(data.station, STATIONS.map(({ id }) => id), INITIAL.station),
    zoom: between(data.zoom, { min: 0, max: 1 }, INITIAL.zoom),
    steady: typeof data.steady === "boolean" ? data.steady : null,
    swap: data.swap === true,
  };
}

let current: Settings | null = null;
const listeners = new Set<() => void>();

function snapshot(): Settings {
  if (!current) {
    try {
      current = parse(localStorage.getItem(KEY));
    } catch {
      current = INITIAL;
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

export const useSettings = () => useSyncExternalStore(subscribe, snapshot, () => INITIAL);

export function saveSettings(change: Partial<Settings>) {
  current = { ...snapshot(), ...change };
  try {
    localStorage.setItem(KEY, JSON.stringify(current));
  } catch {
    // Storage can be full or blocked. The page still works until it is closed.
  }
  for (const listener of listeners) listener();
}
