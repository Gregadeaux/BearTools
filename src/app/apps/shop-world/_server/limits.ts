import "server-only";
import { and, eq, gte, inArray } from "drizzle-orm";
import { shopWorldLog as log } from "../_db/schema";
import { Sorry } from "./check";
import type { Db } from "./store";

// Enough for the busiest brainstorm, too little for a script that floods the shop.
// `most`: how many at once. `seconds`: how long until one more is allowed. `day`: how many in a day.
const LIMITS = {
  vote: { most: 60, seconds: 1, day: 3000 },
  write: { most: 20, seconds: 4, day: 1000 },
  dress: { most: 30, seconds: 3, day: 1000 },
  flag: { most: 8, seconds: 30, day: 60 },
  lead: { most: 40, seconds: 1, day: 5000 },
  upload: { most: 15, seconds: 60, day: 200 },
  move: { most: 20, seconds: 0.12, day: Infinity },
  ask: { most: 60, seconds: 1, day: 5000 },
  "ask-picture": { most: 5, seconds: 10, day: 300 },
} as const;
export type LimitName = keyof typeof LIMITS;

const DAY_SECONDS = 86_400;

type Bucket = { left: number; at: number };
type Gate = { inside: number; waiting: (() => void)[] };
/** On globalThis because each address may load its own copy of this file. */
const shared = globalThis as { shopWorldBuckets?: Map<string, Bucket>; shopWorldGates?: Map<string, Gate> };
const buckets: Map<string, Bucket> = (shared.shopWorldBuckets ??= new Map());
const gates: Map<string, Gate> = (shared.shopWorldGates ??= new Map());

function take(key: string, most: number, seconds: number): boolean {
  const now = Date.now();
  const bucket = buckets.get(key) ?? { left: most, at: now };
  const left = Math.min(most, bucket.left + (now - bucket.at) / 1000 / seconds);
  buckets.set(key, { left: left < 1 ? left : left - 1, at: now });
  return left >= 1;
}

/** Takes one turn. False when this person has to wait. */
export function takeTurn(name: LimitName, personId: number): boolean {
  const { most, seconds, day } = LIMITS[name];
  if (buckets.size > 5000) {
    // Anything untouched for a day is full again.
    for (const [old, { at }] of buckets) if (Date.now() - at > DAY_SECONDS * 1000) buckets.delete(old);
  }
  return (
    take(`${name}:${personId}`, most, seconds) &&
    (day === Infinity || take(`${name}:day:${personId}`, day, DAY_SECONDS / day))
  );
}

export function needTurn(name: LimitName, personId: number): void {
  if (!takeTurn(name, personId)) throw new Sorry("Whoa, that was a lot at once. Wait a little and try again.");
}

/** What one person can add in 24 hours. Counted in the log, so a restart doesn't start it over. */
const PER_DAY = {
  card: { most: 150, words: "cards", kind: "piece", actions: ["add", "make-card", "carry"] },
  reply: { most: 400, words: "replies", kind: "reply", actions: ["add"] },
  picture: { most: 60, words: "pictures", kind: "picture", actions: ["upload"] },
  build: { most: 60, words: "builds", kind: "build", actions: ["add"] },
};

export async function needRoomToday(db: Db, what: keyof typeof PER_DAY, personId: number): Promise<void> {
  const { most, words, kind, actions } = PER_DAY[what];
  const count = await db.$count(
    log,
    and(
      eq(log.personId, personId),
      gte(log.at, new Date(Date.now() - DAY_SECONDS * 1000)),
      eq(log.targetKind, kind),
      inArray(log.action, actions),
    ),
  );
  if (count >= most) throw new Sorry(`That's ${most} ${words} from you in one day. Come back tomorrow, or talk to a lead.`);
}

/**
 * Lets at most `most` things happen at once and makes the rest wait. Answers with a function that lets the next one in,
 * or null when too many are waiting or `signal` gave up.
 */
export async function enter(name: string, most: number, signal?: AbortSignal): Promise<(() => void) | null> {
  const gate = gates.get(name) ?? { inside: 0, waiting: [] };
  gates.set(name, gate);
  if (gate.inside >= most) {
    if (gate.waiting.length >= 100 || signal?.aborted) return null;
    const isIn = await new Promise<boolean>((resolve) => {
      const next = () => {
        signal?.removeEventListener("abort", giveUp);
        resolve(true);
      };
      const giveUp = () => {
        gate.waiting = gate.waiting.filter((one) => one !== next);
        resolve(false);
      };
      gate.waiting.push(next);
      signal?.addEventListener("abort", giveUp, { once: true });
    });
    // Whoever left kept the place for this one, so nothing is counted here.
    if (!isIn) return null;
  } else gate.inside += 1;

  let isOut = false;
  return () => {
    if (isOut) return;
    isOut = true;
    const next = gate.waiting.shift();
    if (next) return next();
    gate.inside -= 1;
    if (gate.inside === 0) gates.delete(name);
  };
}
