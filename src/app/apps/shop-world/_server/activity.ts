import "server-only";
import { and, desc, eq, inArray, isNull, lt, type SQL } from "drizzle-orm";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldFlags as flags,
  shopWorldLog as log,
  shopWorldPeople as people,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
  shopWorldShops as shops,
} from "../_db/schema";
import type { Db } from "./store";

export type LogRow = typeof log.$inferSelect;
export type ThingKind = "piece" | "reply" | "build" | "shop" | "area";

const did = (...actions: string[]) => inArray(log.action, actions);
const to = (...kinds: string[]) => inArray(log.targetKind, kinds);

/** What a lead can filter by. */
export const DEEDS: Record<string, { label: string; which: SQL | undefined }> = {
  all: { label: "Everything", which: undefined },
  cards: { label: "Cards", which: and(to("piece"), did("add", "edit", "make-card", "carry", "block")) },
  replies: { label: "Replies", which: and(to("reply"), did("add")) },
  votes: { label: "Votes", which: did("vote") },
  builds: { label: "Builds", which: and(to("build"), did("add")) },
  hidden: { label: "Hidden and put back", which: did("hide", "restore", "archive", "hide-all", "restore-all") },
  flags: { label: "Flags", which: did("flag", "finish-flag") },
  shops: { label: "Shops and subsystems", which: to("shop", "area") },
  people: { label: "Outfits, names and roles", which: did("outfit", "rename", "role") },
  pictures: { label: "Pictures", which: did("upload", "clean-up") },
};

export const PAGE_SIZE = 50;

/** Newest first. `before`: only what happened before this line of the log. */
export async function loadLog(db: Db, filter: { person: number | null; deed: string; before: number | null }) {
  const rows = await db
    .select()
    .from(log)
    .where(
      and(
        filter.person ? eq(log.personId, filter.person) : undefined,
        DEEDS[filter.deed].which,
        filter.before ? lt(log.id, filter.before) : undefined,
      ),
    )
    .orderBy(desc(log.id))
    .limit(PAGE_SIZE + 1);
  return { rows: rows.slice(0, PAGE_SIZE), hasMore: rows.length > PAGE_SIZE };
}

export type Thing = {
  kind: ThingKind;
  id: number;
  title: string;
  text: string;
  shopId: number;
  /** The card to open to see it. */
  pieceId: number | null;
  by: number;
  picture: string | null;
  hidden: { by: number | null; why: string | null } | null;
};

export const thingKey = (kind: string, id: number | string) => `${kind}:${id}`;

/** How these things are right now, by thingKey. */
export async function loadThings(db: Db, wanted: { kind: string; id: number }[]): Promise<Map<string, Thing>> {
  const ids = (kind: ThingKind) => [...new Set(wanted.filter((one) => one.kind === kind).map(({ id }) => id))];
  const [pieceRows, replyRows, buildRows, shopRows, areaRows] = await Promise.all([
    db
      .select({ piece: pieces, shopId: areas.shopId })
      .from(pieces)
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(inArray(pieces.id, ids("piece"))),
    db
      .select({ reply: replies, shopId: areas.shopId, title: pieces.title })
      .from(replies)
      .innerJoin(pieces, eq(pieces.id, replies.pieceId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(inArray(replies.id, ids("reply"))),
    db.select().from(builds).where(inArray(builds.id, ids("build"))),
    db.select().from(shops).where(inArray(shops.id, ids("shop"))),
    db.select().from(areas).where(inArray(areas.id, ids("area"))),
  ]);
  const hiding = (row: { hiddenAt: Date | null; hiddenBy: number | null; hiddenWhy: string | null }) =>
    row.hiddenAt ? { by: row.hiddenBy, why: row.hiddenWhy } : null;
  const archive = (row: { archivedAt: Date | null }) => (row.archivedAt ? { by: null, why: null } : null);
  const things: Thing[] = [
    ...pieceRows.map(({ piece, shopId }) => ({
      kind: "piece" as const, id: piece.id, title: piece.title, text: piece.body, shopId, pieceId: piece.id,
      by: piece.createdBy, picture: piece.picture, hidden: hiding(piece),
    })),
    ...replyRows.map(({ reply, shopId, title }) => ({
      kind: "reply" as const, id: reply.id, title: reply.body, text: `A reply on ${title}`, shopId, pieceId: reply.pieceId,
      by: reply.createdBy, picture: null, hidden: hiding(reply),
    })),
    ...buildRows.map((row) => ({
      kind: "build" as const, id: row.id, title: row.name, text: "", shopId: row.shopId, pieceId: null,
      by: row.createdBy, picture: null, hidden: hiding(row),
    })),
    ...shopRows.map((row) => ({
      kind: "shop" as const, id: row.id, title: row.name, text: "", shopId: row.id, pieceId: null,
      by: row.createdBy, picture: null, hidden: archive(row),
    })),
    ...areaRows.map((row) => ({
      kind: "area" as const, id: row.id, title: row.name, text: "", shopId: row.shopId, pieceId: null,
      by: row.createdBy, picture: null, hidden: archive(row),
    })),
  ];
  return new Map(things.map((thing) => [thingKey(thing.kind, thing.id), thing]));
}

type OpenFlag = { id: number; by: number; why: string; at: number };

/** What people asked a lead to look at, the longest waiting first. Several flags on one thing count as one. */
export async function loadOpenFlags(db: Db): Promise<{ thing: Thing; flags: OpenFlag[] }[]> {
  const rows = await db.select().from(flags).where(isNull(flags.doneAt)).orderBy(flags.id);
  const things = await loadThings(db, rows.map(({ targetKind, targetId }) => ({ kind: targetKind, id: targetId })));
  const byThing = new Map<string, OpenFlag[]>();
  for (const { id, targetKind, targetId, createdBy, why, createdAt } of rows) {
    const key = thingKey(targetKind, targetId);
    byThing.set(key, [...(byThing.get(key) ?? []), { id, by: createdBy, why, at: createdAt.getTime() }]);
  }
  return [...byThing].flatMap(([key, list]) => {
    const thing = things.get(key);
    return thing ? [{ thing, flags: list }] : [];
  });
}

/** Everyone who ever came by, by name. */
export const loadNames = (db: Db) =>
  db.select({ id: people.id, name: people.name, role: people.role }).from(people).orderBy(people.name);

/** Lines about a thing that can be hidden or put back from the log. */
export const canUndo = ({ action, targetKind }: LogRow) =>
  !["vote", "upload"].includes(action) && ["piece", "reply", "build", "shop", "area"].includes(targetKind);
