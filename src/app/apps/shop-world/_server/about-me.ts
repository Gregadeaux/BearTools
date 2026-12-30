import "server-only";
import { and, eq, gte, inArray, isNull, ne, or, sql } from "drizzle-orm";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldFlags as flags,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
} from "../_db/schema";
import type { Notice, PersonId, Target } from "../_lib/types";
import { isListening, tellLeads, tellPerson } from "./hub";
import type { Db } from "./store";

// What only one person hears: that a lead hid something of theirs, and which of their flags still wait for a lead.

/** How long hidden things still show: to leads in the shop, and to whoever made them as a notice. */
export const HIDDEN_SHOWS_MS = 14 * 86_400_000;
const MOST_NOTICES = 20;

/** What this person made in this shop and someone else hid, newest first. It doesn't say who hid it. */
export async function loadNotices(db: Db, personId: PersonId, shopId: number): Promise<Notice[]> {
  const since = new Date(Date.now() - HIDDEN_SHOWS_MS);
  const taken = (table: typeof pieces | typeof replies | typeof builds) =>
    and(eq(table.createdBy, personId), gte(table.hiddenAt, since), ne(table.hiddenBy, personId));
  const inShop = and(eq(areas.shopId, shopId), isNull(areas.archivedAt));
  const [cards, said, made] = await Promise.all([
    db
      .select({ id: pieces.id, text: pieces.title, why: pieces.hiddenWhy, at: pieces.hiddenAt })
      .from(pieces)
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(and(taken(pieces), inShop)),
    db
      .select({ id: replies.id, text: replies.body, why: replies.hiddenWhy, at: replies.hiddenAt })
      .from(replies)
      .innerJoin(pieces, eq(pieces.id, replies.pieceId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(and(taken(replies), inShop)),
    db
      .select({ id: builds.id, text: builds.name, why: builds.hiddenWhy, at: builds.hiddenAt })
      .from(builds)
      .where(and(taken(builds), eq(builds.shopId, shopId))),
  ]);
  const as = (kind: Target["kind"], rows: typeof cards) =>
    rows.map(({ id, text, why, at }) => ({ kind, id, text, why: why ?? "", at: at?.getTime() ?? 0 }));
  return [...as("piece", cards), ...as("reply", said), ...as("build", made)]
    .sort((a, b) => b.at - a.at || b.id - a.id)
    .slice(0, MOST_NOTICES);
}

/** What this person flagged in this shop and no lead has settled yet. */
export async function loadFlagged(db: Db, personId: PersonId, shopId: number): Promise<Target[]> {
  const mine = and(isNull(flags.doneAt), eq(flags.createdBy, personId));
  const ofKind = (kind: Target["kind"]) => and(mine, eq(flags.targetKind, kind));
  const found = { kind: flags.targetKind, id: flags.targetId };
  const lists = await Promise.all([
    db
      .selectDistinct(found)
      .from(flags)
      .innerJoin(pieces, eq(pieces.id, flags.targetId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(and(ofKind("piece"), eq(areas.shopId, shopId))),
    db
      .selectDistinct(found)
      .from(flags)
      .innerJoin(replies, eq(replies.id, flags.targetId))
      .innerJoin(pieces, eq(pieces.id, replies.pieceId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(and(ofKind("reply"), eq(areas.shopId, shopId))),
    db
      .selectDistinct(found)
      .from(flags)
      .innerJoin(builds, eq(builds.id, flags.targetId))
      .where(and(ofKind("build"), eq(builds.shopId, shopId))),
  ]);
  return lists.flat();
}

/** One new list for the person who made these things, in each shop where they are looking right now. */
export async function tellNotices(db: Db, personId: PersonId, shopIds: Iterable<number>): Promise<void> {
  for (const shopId of new Set(shopIds))
    if (isListening(personId, shopId))
      tellPerson(personId, shopId, { type: "notices", notices: await loadNotices(db, personId, shopId) });
}

export async function tellFlagged(db: Db, personId: PersonId, shopIds: Iterable<number>): Promise<void> {
  for (const shopId of new Set(shopIds))
    if (isListening(personId, shopId))
      tellPerson(personId, shopId, { type: "flagged", flagged: await loadFlagged(db, personId, shopId) });
}

/** Who still waits for a lead to look at one of these. Ask before settling them. */
export async function findFlaggers(db: Db, things: Target[]): Promise<PersonId[]> {
  const found = new Set<PersonId>();
  // A few hundred at a time, because a query can't take any number of ids.
  for (let n = 0; n < things.length; n += 500) {
    const some = things.slice(n, n + 500);
    const ids = (kind: Target["kind"]) => some.filter((one) => one.kind === kind).map(({ id }) => id);
    const is = (kind: Target["kind"]) => and(eq(flags.targetKind, kind), inArray(flags.targetId, ids(kind)));
    const rows = await db
      .selectDistinct({ id: flags.createdBy })
      .from(flags)
      .where(and(isNull(flags.doneAt), or(is("piece"), is("reply"), is("build"))));
    for (const { id } of rows) found.add(id);
  }
  return [...found];
}

/** For leads. Several flags on one thing count as one. */
export async function countOpenFlags(db: Db): Promise<number> {
  const [row] = await db
    .select({ open: sql<number>`count(distinct ${flags.targetKind} || ':' || ${flags.targetId})` })
    .from(flags)
    .where(isNull(flags.doneAt));
  return row?.open ?? 0;
}

/** After flags were added or settled. */
export async function tellOpenFlags(db: Db): Promise<void> {
  tellLeads({ type: "flags", open: await countOpenFlags(db) });
}
