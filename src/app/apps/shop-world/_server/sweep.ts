import "server-only";
import { and, desc, eq, gte, inArray, isNull, or, sql, type SQL } from "drizzle-orm";
import type { Member } from "@/lib/auth/access";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldFlags as flags,
  shopWorldLog as log,
  shopWorldPeople as people,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
} from "../_db/schema";
import { findFlaggers, tellFlagged, tellNotices, tellOpenFlags } from "./about-me";
import { leaveIdea, reloadEveryone } from "./hub";
import type { Asker } from "./me";
import { publishBuild, publishPiece } from "./publish";
import { logged, logRow, write, type Db, type LogEntry } from "./store";

// Hiding everything one person posted, for when someone floods the shop, and undoing exactly that.
// A sweep is known by who did it, whose things they were, and when: all of them get the same time.

const RANK = { student: 0, lead: 1, admin: 2 } as const;

/** Leads can sweep students, admins can also sweep leads. */
export const canSweep = (me: Pick<Asker, "role">, role: Member["role"]) => RANK[me.role] > RANK[role];

export async function findPerson(db: Db, id: number) {
  const [person] = await db
    .select({ id: people.id, name: people.name, role: people.role })
    .from(people)
    .where(eq(people.id, id));
  return person;
}

type Table = typeof pieces | typeof replies | typeof builds;
type Thing = {
  kind: "piece" | "reply" | "build";
  id: number; title: string; text: string | null; shopId: number; pieceId: number | null; areaId: number | null; at: Date;
};

/** The cards, replies and builds that `rule` picks, also in archived shops: those can come back. */
async function findThings(db: Db, rule: (table: Table) => SQL | undefined): Promise<Thing[]> {
  const [cards, said, made] = await Promise.all([
    db
      .select({
        id: pieces.id, title: pieces.title, text: pieces.body, shopId: areas.shopId, pieceId: pieces.id, areaId: areas.id,
        at: pieces.createdAt,
      })
      .from(pieces)
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(rule(pieces)),
    db
      .select({
        id: replies.id, title: replies.body, text: sql<null>`null`, shopId: areas.shopId, pieceId: pieces.id, areaId: areas.id,
        at: replies.createdAt,
      })
      .from(replies)
      .innerJoin(pieces, eq(pieces.id, replies.pieceId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(rule(replies)),
    db
      .select({
        id: builds.id, title: builds.name, text: sql<null>`null`, shopId: builds.shopId, pieceId: sql<null>`null`,
        areaId: sql<null>`null`, at: builds.createdAt,
      })
      .from(builds)
      .where(rule(builds)),
  ]);
  return [
    ...cards.map((one) => ({ ...one, kind: "piece" as const })),
    ...said.map((one) => ({ ...one, kind: "reply" as const })),
    ...made.map((one) => ({ ...one, kind: "build" as const })),
  ];
}

const shownBy = (personId: number, since: Date | null) => (table: Table) =>
  and(eq(table.createdBy, personId), isNull(table.hiddenAt), since ? gte(table.createdAt, since) : undefined);

const sweptBy = (hiddenBy: number, personId: number, at: Date) => (table: Table) =>
  and(eq(table.createdBy, personId), eq(table.hiddenBy, hiddenBy), eq(table.hiddenAt, at));

/** When everything of theirs that shows was posted. */
export async function loadPosted(db: Db, personId: number): Promise<number[]> {
  return (await findThings(db, shownBy(personId, null))).map(({ at }) => at.getTime());
}

/** One line in the log for each thing, a hundred lines at a time. */
function logThings(db: Db, me: Asker, action: string, writtenBy: number, things: Thing[], why?: string) {
  const rows = things.map(({ kind, id, title, text, shopId, pieceId }) =>
    logRow(me, {
      action, kind, id, shopId,
      detail: { title, before: (action === "hide" && text) || undefined, why, writtenBy, pieceId: pieceId ?? undefined },
    }),
  );
  return Array.from({ length: Math.ceil(rows.length / 100) }, (_, n) =>
    db.insert(log).values(rows.slice(n * 100, n * 100 + 100)),
  );
}

const TABLES = [pieces, replies, builds] as const;

type Summary = { title: string; count: number; at: number; since?: number; why?: string };
const summary = (action: string, personId: number, detail: Summary): LogEntry => ({
  action, kind: "person", id: personId, detail,
});

/** Hides them all in one go. Answers with how many. */
export async function sweep(db: Db, me: Asker, person: { id: number; name: string }, since: Date | null, why: string) {
  const things = await findThings(db, shownBy(person.id, since));
  if (things.length === 0) return 0;
  // The database keeps whole seconds.
  const at = new Date(Math.floor(Date.now() / 1000) * 1000);
  const set = { hiddenAt: at, hiddenBy: me.id, hiddenWhy: why || null };
  const swept = sweptBy(me.id, person.id, at);
  const flaggers = await findFlaggers(db, things);
  const ids = (table: Table) => db.select({ id: table.id }).from(table).where(swept(table));
  await write(db, [
    db.update(pieces).set(set).where(shownBy(person.id, since)(pieces)),
    db.update(replies).set(set).where(shownBy(person.id, since)(replies)),
    db.update(builds).set(set).where(shownBy(person.id, since)(builds)),
    db
      .update(flags)
      .set({ doneAt: at, doneBy: me.id })
      .where(
        and(
          isNull(flags.doneAt),
          or(
            and(eq(flags.targetKind, "piece"), inArray(flags.targetId, ids(pieces))),
            and(eq(flags.targetKind, "reply"), inArray(flags.targetId, ids(replies))),
            and(eq(flags.targetKind, "build"), inArray(flags.targetId, ids(builds))),
          ),
        ),
      ),
    ...logThings(db, me, "hide", person.id, things, why || undefined),
    logged(db, me, summary("hide-all", person.id, {
      title: person.name, count: things.length, at: at.getTime(), since: since?.getTime(), why: why || undefined,
    })),
  ]);
  await publishAll(db, me, things, true);
  const shopIds = things.map(({ shopId }) => shopId);
  await tellNotices(db, person.id, shopIds);
  for (const id of flaggers) await tellFlagged(db, id, shopIds);
  if (flaggers.length > 0) await tellOpenFlags(db);
  return things.length;
}

export type Sweep = { id: number; by: string; byId: number; at: number; count: number };

/** Sweeps of this person's things that still hide something, newest first. */
export async function loadSweeps(db: Db, personId: number): Promise<Sweep[]> {
  const rows = await db
    .select()
    .from(log)
    .where(and(eq(log.targetKind, "person"), eq(log.targetId, String(personId)), eq(log.action, "hide-all")))
    .orderBy(desc(log.id))
    .limit(20);
  const list = await Promise.all(
    rows.map(async (row) => {
      const { at } = row.detail as Summary;
      const rule = sweptBy(row.personId, personId, new Date(at));
      const counts = await Promise.all(TABLES.map((table) => db.$count(table, rule(table))));
      return { id: row.id, by: row.name, byId: row.personId, at, count: counts.reduce((a, b) => a + b, 0) };
    }),
  );
  return list.filter(({ count }) => count > 0);
}

/** Puts back what this sweep hid and nobody dealt with since. Answers with how many. */
export async function undoSweep(db: Db, me: Asker, person: { id: number; name: string }, { byId, at }: Sweep) {
  const swept = sweptBy(byId, person.id, new Date(at));
  const things = await findThings(db, swept);
  if (things.length === 0) return 0;
  const set = { hiddenAt: null, hiddenBy: null, hiddenWhy: null };
  await write(db, [
    db.update(pieces).set(set).where(swept(pieces)),
    db.update(replies).set(set).where(swept(replies)),
    db.update(builds).set(set).where(swept(builds)),
    ...logThings(db, me, "restore", person.id, things),
    logged(db, me, summary("restore-all", person.id, { title: person.name, count: things.length, at })),
  ]);
  await publishAll(db, me, things, false);
  await tellNotices(db, person.id, things.map(({ shopId }) => shopId));
  return things.length;
}

/** With more cards than this, open pages load the shop again instead of hearing about each one. */
const MOST_ONE_BY_ONE = 30;

async function publishAll(db: Db, me: Asker, things: Thing[], isHidden: boolean): Promise<void> {
  const cards = new Set(things.flatMap(({ pieceId }) => pieceId ?? []));
  const made = things.filter(({ kind }) => kind === "build");
  if (cards.size + made.length <= MOST_ONE_BY_ONE) {
    for (const id of cards) await publishPiece(db, me, id, true);
    for (const { id, shopId } of made) await publishBuild(db, me, id, shopId);
    return;
  }
  if (isHidden)
    for (const { kind, id, shopId, areaId } of things) if (kind === "piece" && areaId) leaveIdea(shopId, id, areaId);
  reloadEveryone();
}
