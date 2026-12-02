import { KITS } from "./kits";
import type { Rigging } from "./model";

// Everything the person can set, and how it travels in a shared link:
// /apps/elevator?goal=72&stages=2&stage=42&carriage=10&reach=5&kit=wcp&rigging=cascade&overlap=6&base=2

export type Settings = {
  goal: number;
  stages: number;
  frameLength: number;
  carriageHeight: number;
  reachOffset: number;
  kitId: string;
  rigging: Rigging;
  minOverlap: number;
  baseHeight: number;
};

export const DEFAULTS: Settings = {
  goal: 72,
  stages: 2,
  frameLength: 42,
  carriageHeight: 10,
  reachOffset: 5,
  kitId: KITS[0].id,
  rigging: "cascade",
  minOverlap: 6,
  baseHeight: 2,
};

/** The limits of each slider, also used to keep values from a link sane. */
export const RANGES = {
  goal: { min: 12, max: 120 },
  stages: { min: 1, max: 4 },
  frameLength: { min: 12, max: 60 },
  carriageHeight: { min: 4, max: 24 },
  reachOffset: { min: -12, max: 36 },
  minOverlap: { min: 2, max: 16 },
  baseHeight: { min: 0, max: 12 },
} as const;

type NumberKey = keyof typeof RANGES;

const NUMBER_PARAMS: Record<NumberKey, string> = {
  goal: "goal",
  stages: "stages",
  frameLength: "stage",
  carriageHeight: "carriage",
  reachOffset: "reach",
  minOverlap: "overlap",
  baseHeight: "base",
};

type Params = Record<string, string | string[] | undefined>;

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

/** Reads settings from a link. Anything missing or nonsensical falls back to the default. */
export function parseSettings(params: Params): Settings {
  const settings = { ...DEFAULTS };

  for (const key of Object.keys(RANGES) as NumberKey[]) {
    const raw = first(params[NUMBER_PARAMS[key]]);
    const value = raw === undefined || raw === "" ? NaN : Number(raw);
    if (!Number.isFinite(value)) continue;
    const { min, max } = RANGES[key];
    const step = key === "stages" ? 1 : 0.5;
    const snapped = Math.round(value / step) * step;
    settings[key] = Math.min(Math.max(snapped, min), max);
  }

  const kit = first(params.kit);
  if (KITS.some((candidate) => candidate.id === kit)) {
    settings.kitId = kit as string;
  }

  const rigging = first(params.rigging);
  if (rigging === "cascade" || rigging === "continuous") {
    settings.rigging = rigging;
  }

  return settings;
}

/** The query string for a link that reopens the calculator with these settings. */
export function settingsQuery(settings: Settings): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(RANGES) as NumberKey[]) {
    params.set(NUMBER_PARAMS[key], String(settings[key]));
  }
  params.set("kit", settings.kitId);
  params.set("rigging", settings.rigging);
  return params.toString();
}
