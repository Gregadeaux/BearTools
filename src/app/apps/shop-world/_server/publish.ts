import "server-only";
import { and, eq, inArray, isNull, or } from "drizzle-orm";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldLinks as links,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
  shopWorldShops as shops,
} from "../_db/schema";
import type { Area, Build, Person, Piece } from "../_lib/types";
import { loadBuilds, loadPieces, loadShops } from "./data";
import { leaveIdea, tell, tellEveryone } from "./hub";
import type { Asker } from "./me";
import type { Db } from "./store";

// Tells every open page about a change after it is saved. Always inside inTurn, so that events go out in order.

const asPerson = ({ id, name, look }: Asker): Person => ({ id, name, look });

/** Everything linked to a card: what it was built on, what was built on it, the card whose reply it came from, and cards with the same picture. */
async function linkedTo(db: Db, id: number): Promise<number[]> {
  const [pairs, sources, samePicture] = await Promise.all([
    db.select().from(links).where(or(eq(links.pieceId, id), eq(links.fromId, id))),
    db.select({ id: replies.pieceId }).from(replies).where(eq(replies.cardId, id)),
    // Hiding a card can take its picture away from its copies.
    db
      .select({ id: pieces.id })
      .from(pieces)
      .where(inArray(pieces.picture, db.select({ file: pieces.picture }).from(pieces).where(eq(pieces.id, id)))),
  ]);
  const all = [...pairs.flatMap(({ pieceId, fromId }) => [pieceId, fromId]), ...[...sources, ...samePicture].map((one) => one.id)];
  return [...new Set(all)].filter((one) => one !== id);
}

/**
 * Answers with the card as this person sees it, or null when it is hidden from them.
 * `withLinked` also refreshes the cards linked to it: for a new, renamed, hidden or restored card.
 */
export async function publishPiece(db: Db, me: Asker, id: number, withLinked = false): Promise<Piece | null> {
  const ids = [id, ...(withLinked ? await linkedTo(db, id) : [])];
  const which = inArray(pieces.id, ids);
  const [forLeads, forOthers, places] = await Promise.all([
    loadPieces(db, which, true),
    loadPieces(db, which, false),
    db
      .select({ id: pieces.id, areaId: areas.id, shopId: areas.shopId })
      .from(pieces)
      .innerJoin(areas, eq(areas.id, pieces.areaId))
      .where(which),
  ]);
  const people = [asPerson(me)];
  const event = ({ pieces: list, far }: typeof forLeads, one: number) => {
    const piece = list.find((entry) => entry.id === one);
    if (!piece) return null;
    const near = far.filter((entry) => piece.from.includes(entry.id) || entry.from.includes(piece.id));
    return { type: "piece" as const, piece, people, far: near };
  };
  const gone = { type: "piece-gone" as const, id };
  for (const place of places) {
    const forLead = event(forLeads, place.id);
    const forOther = event(forOthers, place.id);
    tell(place.shopId, forLead, forOther ?? { type: "piece-gone", id: place.id });
    if (place.id === id && !forOther) {
      leaveIdea(place.shopId, id, place.areaId);
      // Other shops only knew it as a small card linked to one of theirs.
      const here = place.shopId;
      for (const shopId of new Set(places.map((one) => one.shopId))) if (shopId !== here) tell(shopId, gone);
    }
  }
  return (me.isLead ? forLeads : forOthers).pieces.find((entry) => entry.id === id) ?? null;
}

export async function publishBuild(db: Db, me: Asker, id: number, shopId: number): Promise<Build | null> {
  const [build] = await loadBuilds(db, eq(builds.id, id), true);
  // Its shop is archived, so nobody has it open.
  if (!build) return null;
  const event = { type: "build" as const, build, people: [asPerson(me)] };
  tell(shopId, event, build.hidden ? { type: "build-gone", id } : event);
  return build;
}

export const publishArea = (area: Area) => tell(area.shopId, { type: "area", area });

export const publishShops = async (db: Db) => tellEveryone({ type: "shops", shops: await loadShops(db) });

/** Whether everyone in the shop can be at this place. */
export async function isPlace(db: Db, shopId: number, kind: "area" | "idea", id: number): Promise<boolean> {
  const inShop = and(eq(areas.shopId, shopId), isNull(areas.archivedAt), isNull(shops.archivedAt));
  const rows =
    kind === "area"
      ? await db
          .select({ id: areas.id })
          .from(areas)
          .innerJoin(shops, eq(shops.id, areas.shopId))
          .where(and(eq(areas.id, id), inShop))
      : await db
          .select({ id: pieces.id })
          .from(pieces)
          .innerJoin(areas, eq(areas.id, pieces.areaId))
          .innerJoin(shops, eq(shops.id, areas.shopId))
          .where(and(eq(pieces.id, id), isNull(pieces.hiddenAt), inShop));
  return rows.length > 0;
}
