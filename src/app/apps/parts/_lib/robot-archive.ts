import "server-only";

import { ROBOT_ARCHIVE_URL } from "@/lib/auth/config";
import { ToolError } from "./tool-error";

// Reads the robot archive, a separate app, over the network. It answers only requests with the shared
// ROBOT_ARCHIVE_KEY, which stays on this server: it never goes to Claude, a browser or a log.

/** One robot in the archive's index. Its id is "<season>-<team>". */
export type IndexEntry = {
  id: string;
  year: number;
  team: number;
  name: string;
  robot?: string;
  season_rank: number;
  record: string;
  archetype: string | null;
  drive?: string | null;
  tags: string[];
  kinds: string[];
  has: string[];
};

export type Mechanism = {
  name: string;
  kind: string;
  detail?: string;
  motors?: string;
  ratio?: string;
  materials?: string;
  source?: string;
};

type Link = { url?: string | null; title?: string; label?: string; kind?: string };
type Json = Record<string, unknown>;

/** The parts of a robot's record that the tools use. The archive's docs/DATA_CONTRACT.md has the whole format. */
export type RobotRecord = {
  id: string;
  year: number;
  team: number;
  name: string;
  season_rank: number;
  season_teams: number;
  xp: number;
  epa?: number | null;
  record: string;
  game?: { name?: string; summary?: string };
  description?: Json & { subsystems?: Mechanism[] };
  mechanical?: Json & { mechanisms?: Json[] };
  code?: { status?: string; repos?: Json[] };
  cad?: Json & { status?: string; links?: Link[]; reconstruction?: boolean };
  binder?: {
    files?: { path: string; title: string; pages?: number | null; url?: string | null; kind?: string }[];
    threads?: Link[];
  };
  about?: { youtube_id: string; title: string; kind?: string }[];
  tba?: { url?: string; events?: Json[] };
};

const DOWN =
  "The robot archive can't be reached right now. Tell the person, and don't fill in robot facts from memory. The parts tools still work.";

/** The file at an address of the archive, or null when it has no such file. */
async function read(path: string): Promise<Response | null> {
  const key = process.env.ROBOT_ARCHIVE_KEY ?? "";
  if (key.length < 32) {
    console.error("robots: ROBOT_ARCHIVE_KEY is not set");
    throw new ToolError(DOWN);
  }
  let response: Response;
  try {
    response = await fetch(new URL(`/robots/${path}`, ROBOT_ARCHIVE_URL), {
      headers: { "x-beartools-key": key, accept: "*/*" },
      cache: "no-store",
      // The key must not follow a redirect to another address.
      redirect: "manual",
      // The archive sleeps when nobody uses it and needs some seconds to start.
      signal: AbortSignal.timeout(20_000),
    });
  } catch (error) {
    console.error("robots: the archive did not answer", path, error instanceof Error ? error.name : "");
    throw new ToolError(DOWN);
  }
  if (response.status === 404) return null;
  if (!response.ok) {
    console.error("robots: the archive answered", response.status, path);
    throw new ToolError(DOWN);
  }
  return response;
}

async function body<T>(path: string, parse: (response: Response) => Promise<T>): Promise<T | null> {
  const response = await read(path);
  if (!response) return null;
  try {
    return await parse(response);
  } catch (error) {
    console.error("robots: the archive's answer could not be read", path, error instanceof Error ? error.name : "");
    throw new ToolError(DOWN);
  }
}

const KEEP_MS = 60_000;
const KEEP_RECORDS = 100;
type Kept = { slot: string; built: string; robots: IndexEntry[]; records: Map<string, RobotRecord> };
let kept: (Kept & { until: number }) | undefined;

/** The archive publishes into one of two folders ("slots"). Checked again after a minute, so new data shows up soon. */
async function load(): Promise<Kept> {
  if (kept && kept.until > Date.now()) return kept;
  const current = await body("data/current.json", (r) => r.json() as Promise<{ slot: string; built: string }>);
  if (!current || !/^[a-z]+$/.test(current.slot)) throw new ToolError(DOWN);
  if (kept && kept.slot === current.slot && kept.built === current.built) {
    kept.until = Date.now() + KEEP_MS;
    return kept;
  }
  const index = await body(
    `data/${current.slot}/index.json`,
    (r) => r.json() as Promise<{ robots: IndexEntry[] }>,
  );
  if (!index) throw new ToolError(DOWN);
  kept = { ...current, robots: index.robots, records: new Map(), until: Date.now() + KEEP_MS };
  return kept;
}

export const loadRobots = async () => (await load()).robots;

/** One robot's record. Only pass an id that is in the index. */
export async function loadRobot(id: string): Promise<RobotRecord> {
  const { slot, records } = await load();
  const known = records.get(id);
  if (known) return known;
  const record = await body(`data/${slot}/robots/${id}.json`, (r) => r.json() as Promise<RobotRecord>);
  if (!record) throw new ToolError(DOWN);
  records.set(id, record);
  if (records.size > KEEP_RECORDS) records.delete(records.keys().next().value!);
  return record;
}

/** The text of one document file, or null when the archive has none under that name. */
export const loadText = (id: string, file: string) =>
  body(`archive/binders/${id}/${encodeURIComponent(file)}`, (r) => r.text());
