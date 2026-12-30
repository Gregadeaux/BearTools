import "server-only";
import { and, asc, eq, gte, inArray, isNull, or, type AnyColumn, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { getDb } from "@/lib/db/client";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldBuildVotes as buildVotes,
  shopWorldLinks as links,
  shopWorldPeople as people,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
  shopWorldReplyVotes as replyVotes,
  shopWorldShops as shops,
  shopWorldStances as stances,
} from "../_db/schema";
import { cleanLook } from "../_lib/look";
import type {
  Area, Build, BuildPart, FarPiece, Me, Person, Piece, Shop, ShopData, Stance,
} from "../_lib/types";
import { HIDDEN_SHOWS_MS, loadFlagged, loadNotices } from "./about-me";
import { findMe, toMe, type Asker } from "./me";
import { findTakenAway } from "./pictures";
import type { Db } from "./store";

/** Where the files of _server/pictures.ts are on this site. */
export const PICTURES = "/apps/shop-world/pictures/";

const toShop = ({ id, name, season, wall }: typeof shops.$inferSelect): Shop => ({ id, name, season, wall });
const toArea = ({ id, shopId, name, tint }: typeof areas.$inferSelect): Area => ({ id, shopId, name, tint });

export const loadShops = async (db: Db): Promise<Shop[]> =>
  (await db.select().from(shops).where(isNull(shops.archivedAt)).orderBy(asc(shops.id))).map(toShop);

export const loadAreas = async (db: Db, shopId?: number): Promise<Area[]> =>
  (
    await db
      .select()
      .from(areas)
      .where(and(shopId === undefined ? undefined : eq(areas.shopId, shopId), isNull(areas.archivedAt)))
      .orderBy(asc(areas.id))
  ).map(toArea);

export async function loadPeople(db: Db, ids?: number[]): Promise<Person[]> {
  const rows = await db
    .select({ id: people.id, name: people.name, look: people.look })
    .from(people)
    .where(ids && inArray(people.id, ids))
    .orderBy(asc(people.id));
  return rows.map(({ id, name, look }) => ({ id, name, look: cleanLook(look) }));
}

/**
 * Whether something shows, as a rule for the database and as one for a value already read. Leads see hidden things
 * for two weeks. After that they are only on the page "Who did what", so they don't pile up.
 */
function rulesFor(isLead: boolean) {
  const since = new Date(Date.now() - HIDDEN_SHOWS_MS);
  return {
    shows: (hiddenAt: AnyColumn) => (isLead ? or(isNull(hiddenAt), gte(hiddenAt, since)) : isNull(hiddenAt)),
    isShown: (hiddenAt: Date | null) => hiddenAt === null || (isLead && hiddenAt >= since),
  };
}

/**
 * Cards with everything on them. `which` picks the cards. Cards in archived shops and subsystems never show,
 * and hidden ones only for leads, for a while. This is the one place that decides what a person may see.
 */
export async function loadPieces(
  db: Db,
  which: SQL | undefined,
  isLead: boolean,
): Promise<{ pieces: Piece[]; far: FarPiece[]; shopOf: Map<number, number> }> {
  const { shows, isShown } = rulesFor(isLead);
  const shown = and(which, isNull(areas.archivedAt), isNull(shops.archivedAt), shows(pieces.hiddenAt));
  const ids = db
    .select({ id: pieces.id })
    .from(pieces)
    .innerJoin(areas, eq(areas.id, pieces.areaId))
    .innerJoin(shops, eq(shops.id, areas.shopId))
    .where(shown);
  /** The card at the other end of a link. */
  const end = {
    id: pieces.id, title: pieces.title, hiddenAt: pieces.hiddenAt, areaId: areas.id, areaName: areas.name,
    shopId: shops.id, shopName: shops.name, areaArchived: areas.archivedAt, shopArchived: shops.archivedAt,
  };
  const card = alias(pieces, "card");
  const [rows, parents, kids, votes, replyRows, replyVoteRows] = await Promise.all([
    db
      .select({ piece: pieces, shopId: areas.shopId })
      .from(pieces)
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .innerJoin(shops, eq(shops.id, areas.shopId))
      .where(shown)
      .orderBy(asc(pieces.id)),
    db
      .select({ pieceId: links.pieceId, end })
      .from(links)
      .innerJoin(pieces, eq(pieces.id, links.fromId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .innerJoin(shops, eq(shops.id, areas.shopId))
      .where(inArray(links.pieceId, ids)),
    db
      .select({ fromId: links.fromId, end })
      .from(links)
      .innerJoin(pieces, eq(pieces.id, links.pieceId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .innerJoin(shops, eq(shops.id, areas.shopId))
      .where(inArray(links.fromId, ids)),
    db.select().from(stances).where(inArray(stances.pieceId, ids)).orderBy(asc(stances.createdAt)),
    db
      .select({ reply: replies, cardHidden: card.hiddenAt })
      .from(replies)
      .leftJoin(card, eq(card.id, replies.cardId))
      .where(and(inArray(replies.pieceId, ids), shows(replies.hiddenAt)))
      .orderBy(asc(replies.id)),
    db
      .select({ replyId: replyVotes.replyId, personId: replyVotes.personId })
      .from(replyVotes)
      .innerJoin(replies, eq(replies.id, replyVotes.replyId))
      .where(inArray(replies.pieceId, ids))
      .orderBy(asc(replyVotes.createdAt)),
  ]);

  // A lead took this picture away on one card, so a copy of that card doesn't show it either.
  const takenAway = isLead ? new Set() : await findTakenAway(db, rows.flatMap(({ piece }) => piece.picture ?? []));

  const shopOf = new Map(rows.map(({ piece, shopId }) => [piece.id, shopId]));
  const byId = new Map<number, Piece>();
  for (const { piece } of rows)
    byId.set(piece.id, {
      id: piece.id,
      areaId: piece.areaId,
      kind: piece.kind,
      title: piece.title,
      body: piece.body,
      url: piece.url,
      picture: piece.picture && !takenAway.has(piece.picture) ? PICTURES + piece.picture : null,
      block: piece.block,
      color: piece.color,
      by: piece.createdBy,
      at: piece.createdAt.getTime(),
      editedAt: piece.editedAt?.getTime() ?? null,
      from: [],
      votes: [[], [], []],
      replies: [],
      ...(piece.hiddenAt && { hidden: true as const }),
    });

  // A link to another shop shows as a small card, so it needs no more than a name and a place.
  const far = new Map<number, FarPiece>();
  type End = (typeof parents)[number]["end"];
  const isFar = (here: number, one: End) => shopOf.get(here) !== one.shopId;
  // A small card has no way to say it is hidden, so not even leads get hidden ones from another shop.
  const isNear = (here: number, one: End) =>
    !one.areaArchived && !one.shopArchived && (isFar(here, one) ? !one.hiddenAt : isShown(one.hiddenAt));
  const addFar = ({ id, title, areaId, areaName, shopId, shopName }: End) =>
    far.set(id, { id, title, areaId, areaName, shopId, shopName, from: far.get(id)?.from ?? [] });
  for (const { pieceId, end: parent } of parents) {
    if (!isNear(pieceId, parent)) continue;
    if (isFar(pieceId, parent)) addFar(parent);
    byId.get(pieceId)?.from.push(parent.id);
  }
  for (const { fromId, end: kid } of kids)
    if (isFar(fromId, kid) && isNear(fromId, kid)) addFar(kid);
  if (far.size > 0) {
    // What each far card was built on here, also when only one card was asked for.
    const back = await db
      .select({ pieceId: links.pieceId, fromId: links.fromId })
      .from(links)
      .innerJoin(pieces, eq(pieces.id, links.fromId))
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(
        and(
          inArray(links.pieceId, [...far.keys()]),
          inArray(areas.shopId, [...new Set(shopOf.values())]),
          isNull(areas.archivedAt),
          shows(pieces.hiddenAt),
        ),
      );
    for (const { pieceId, fromId } of back) far.get(pieceId)?.from.push(fromId);
  }

  for (const { pieceId, personId, stance } of votes) byId.get(pieceId)?.votes[stance as Stance]?.push(personId);
  const agree = new Map<number, number[]>();
  for (const { replyId, personId } of replyVoteRows) {
    const list = agree.get(replyId);
    if (list) list.push(personId);
    else agree.set(replyId, [personId]);
  }
  for (const { reply, cardHidden } of replyRows)
    byId.get(reply.pieceId)?.replies.push({
      id: reply.id,
      kind: reply.kind,
      body: reply.body,
      by: reply.createdBy,
      at: reply.createdAt.getTime(),
      votes: agree.get(reply.id) ?? [],
      cardId: isShown(cardHidden) ? reply.cardId : null,
      ...(reply.hiddenAt && { hidden: true as const }),
    });
  return { pieces: [...byId.values()], far: [...far.values()], shopOf };
}

/** Builds with their votes, never from archived shops, and hidden ones like hidden cards. */
export async function loadBuilds(db: Db, which: SQL | undefined, isLead: boolean): Promise<Build[]> {
  const shown = and(which, isNull(shops.archivedAt), rulesFor(isLead).shows(builds.hiddenAt));
  const [rows, votes] = await Promise.all([
    db
      .select({ build: builds })
      .from(builds)
      .innerJoin(shops, eq(shops.id, builds.shopId))
      .where(shown)
      .orderBy(asc(builds.id)),
    db
      .select({ buildId: buildVotes.buildId, personId: buildVotes.personId })
      .from(buildVotes)
      .innerJoin(builds, eq(builds.id, buildVotes.buildId))
      .innerJoin(shops, eq(shops.id, builds.shopId))
      .where(shown)
      .orderBy(asc(buildVotes.createdAt)),
  ]);
  const byId = new Map(
    rows.map(({ build: row }) => [
      row.id,
      {
        id: row.id,
        name: row.name,
        parts: row.parts as BuildPart[],
        by: row.createdBy,
        at: row.createdAt.getTime(),
        votes: [] as number[],
        ...(row.hiddenAt && { hidden: true as const }),
      },
    ]),
  );
  for (const { buildId, personId } of votes) byId.get(buildId)?.votes.push(personId);
  return [...byId.values()];
}

/** The shop as this person sees it. Null when there is no such shop, or it was archived. */
export async function loadShopData(shopId: number, me: Pick<Asker, "id" | "isLead">): Promise<ShopData | null> {
  const { isLead } = me;
  const db = await getDb();
  const [row] = await db.select().from(shops).where(and(eq(shops.id, shopId), isNull(shops.archivedAt)));
  if (!row) return null;
  const [areaList, { pieces: cards, far }, buildList, everyone, notices, flagged] = await Promise.all([
    loadAreas(db, shopId),
    loadPieces(db, eq(areas.shopId, shopId), isLead),
    loadBuilds(db, eq(builds.shopId, shopId), isLead),
    loadPeople(db),
    loadNotices(db, me.id, shopId),
    loadFlagged(db, me.id, shopId),
  ]);
  return {
    shop: toShop(row),
    areas: areaList,
    pieces: cards,
    far,
    builds: buildList,
    people: everyone,
    notices,
    flagged,
  };
}

/** The shop that has this idea or subsystem, for a link that doesn't say which shop. */
async function findShopOf(db: Db, { idea, area }: { idea?: number; area?: number }, isLead: boolean) {
  const [row] = idea
    ? await db
        .select({ shopId: areas.shopId })
        .from(pieces)
        .innerJoin(areas, eq(areas.id, pieces.areaId))
        .where(and(eq(pieces.id, idea), rulesFor(isLead).shows(pieces.hiddenAt)))
    : area
      ? await db.select({ shopId: areas.shopId }).from(areas).where(eq(areas.id, area))
      : [];
  return row?.shopId;
}

/**
 * What the page needs to open. Without a shop in the address it opens the one with the idea or subsystem in the address,
 * or else this year's, or else the newest.
 */
export async function loadStart(
  shopId?: number,
  link: { idea?: number; area?: number } = {},
): Promise<{ me: Me; shops: Shop[]; data: ShopData | null }> {
  const me = await findMe();
  if (!me) throw new Error("Your account could not be checked. Reload the page to try again.");
  const db = await getDb();
  const all = await loadShops(db);
  const year = new Date().getFullYear();
  const asked = shopId ?? (await findShopOf(db, link, me.isLead));
  const wanted =
    all.find(({ id }) => id === asked) ?? all.find(({ season }) => season === year) ?? all.at(-1);
  return { me: toMe(me), shops: all, data: wanted ? await loadShopData(wanted.id, me) : null };
}
