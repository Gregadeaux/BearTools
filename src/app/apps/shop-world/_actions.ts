"use server";

import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { requireMember } from "@/lib/auth/server";
import {
  shopWorldAreas as areas,
  shopWorldBuilds as builds,
  shopWorldBuildVotes as buildVotes,
  shopWorldFlags as flags,
  shopWorldLinks as links,
  shopWorldPeople as people,
  shopWorldPictures as pictures,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
  shopWorldReplyVotes as replyVotes,
  shopWorldShops as shops,
  shopWorldStances as stances,
} from "./_db/schema";
import { getBlock } from "./_lib/blocks";
import { cleanLook, type Look } from "./_lib/look";
import {
  AREA_TINTS, KINDS, LIMITS, NOTE_COLORS, readLink, REPLY_KINDS, SHOP_WALLS, STANCES,
  type Area, type Build, type BuildPart, type Kind, type Piece, type ReplyKind, type Result, type Shop, type Stance, type Target,
} from "./_lib/types";
import { findFlaggers, tellFlagged, tellNotices, tellOpenFlags } from "./_server/about-me";
import { indexOf, isId, line, paragraph, Sorry } from "./_server/check";
import { tell, tellEveryone } from "./_server/hub";
import { needRoomToday, needTurn, type LimitName } from "./_server/limits";
import { findMe, type Asker } from "./_server/me";
import { findTakenAway } from "./_server/pictures";
import { publishArea, publishBuild, publishPiece, publishShops } from "./_server/publish";
import { inTurn, logged, newest, write, type Db } from "./_server/store";
import { canSweep, findPerson, loadSweeps, sweep, undoSweep } from "./_server/sweep";

// Any member can call these with any data, so each one decides who is asking and checks everything again.
// Each change goes in one batch with a line in the log that says who did it and what it was before.

/** Runs one change as the person who asked, and turns a problem into a sentence for them. */
async function change<T>(limit: LimitName | "hide", work: (db: Db, me: Asker) => Promise<T>): Promise<Result<T>> {
  try {
    const me = await findMe();
    if (!me) return { ok: false, error: "Your account could not be checked. Reload the page and try again." };
    // Leads can have a lot to clean up, so that doesn't count as writing.
    needTurn(limit === "hide" ? (me.isLead ? "lead" : "write") : limit, me.id);
    if (limit === "lead" && !me.isLead) throw new Sorry("Only leads and admins can do that.");
    return { ok: true, value: await inTurn((db) => work(db, me)) };
  } catch (error) {
    if (error instanceof Sorry) return { ok: false, error: error.message };
    console.error("shop-world: a change failed", error);
    return { ok: false, error: "That did not save. Try again in a moment." };
  }
}

/* What a change is about. Each of these refuses things that are hidden or archived. */

async function findPiece(db: Db, id: unknown) {
  const [found] = isId(id)
    ? await db
        .select({ piece: pieces, shopId: areas.shopId })
        .from(pieces)
        .innerJoin(areas, eq(areas.id, pieces.areaId))
        .innerJoin(shops, eq(shops.id, areas.shopId))
        .where(and(eq(pieces.id, id), isNull(pieces.hiddenAt), isNull(areas.archivedAt), isNull(shops.archivedAt)))
    : [];
  if (!found) throw new Sorry("That card isn't here any more.");
  return { ...found.piece, shopId: found.shopId };
}

async function findReply(db: Db, id: unknown) {
  const [reply] = isId(id)
    ? await db.select().from(replies).where(and(eq(replies.id, id), isNull(replies.hiddenAt)))
    : [];
  if (!reply) throw new Sorry("That reply isn't here any more.");
  return { ...reply, piece: await findPiece(db, reply.pieceId) };
}

async function findBuild(db: Db, id: unknown) {
  const [found] = isId(id)
    ? await db
        .select({ build: builds })
        .from(builds)
        .innerJoin(shops, eq(shops.id, builds.shopId))
        .where(and(eq(builds.id, id), isNull(builds.hiddenAt), isNull(shops.archivedAt)))
    : [];
  if (!found) throw new Sorry("That build isn't here any more.");
  return found.build;
}

async function findShop(db: Db, id: unknown) {
  const [shop] = isId(id) ? await db.select().from(shops).where(and(eq(shops.id, id), isNull(shops.archivedAt))) : [];
  if (!shop) throw new Sorry("That shop isn't here any more.");
  return shop;
}

async function findArea(db: Db, id: unknown) {
  const [found] = isId(id)
    ? await db
        .select({ area: areas })
        .from(areas)
        .innerJoin(shops, eq(shops.id, areas.shopId))
        .where(and(eq(areas.id, id), isNull(areas.archivedAt), isNull(shops.archivedAt)))
    : [];
  if (!found) throw new Sorry("That subsystem isn't here any more.");
  return found.area;
}

/** The changed build, which is also sent to every open page. */
async function shareBuild(db: Db, me: Asker, id: number, shopId: number): Promise<Build> {
  const build = await publishBuild(db, me, id, shopId);
  if (!build) throw new Error(`Build ${id} can't be read back after a change.`);
  return build;
}

/** The changed card, which is also sent to every open page. */
async function share(db: Db, me: Asker, id: number, withLinked = false): Promise<Piece> {
  const piece = await publishPiece(db, me, id, withLinked);
  if (!piece) throw new Error(`Card ${id} can't be read back after a change.`);
  return piece;
}

const isKey = <T extends object>(key: unknown, list: T): key is keyof T =>
  typeof key === "string" && Object.hasOwn(list, key);

/* You */

export async function setLook(look: Look): Promise<Result<Look>> {
  await requireMember();
  return change("dress", async (db, me) => {
    const after = cleanLook(look);
    if (JSON.stringify(after) === JSON.stringify(me.look)) return after;
    await write(db, [
      db.update(people).set({ look: after }).where(eq(people.id, me.id)),
      logged(db, me, { action: "outfit", kind: "person", id: me.id, detail: { title: me.name, before: me.look, after } }),
    ]);
    tellEveryone({ type: "person", person: { id: me.id, name: me.name, look: after } });
    return after;
  });
}

/* Cards */

/** Nobody can bring back a picture that a lead hid, not even whoever sent it. */
async function refuseTakenAway(db: Db, file: string) {
  if ((await findTakenAway(db, [file])).size > 0) throw new Sorry("A lead hid this picture, so it can't go on a new card.");
}

export async function addPiece(input: {
  areaId: number; kind: Kind; title: string; body: string;
  url: string | null; picture: string | null; color: number; from: number[];
}): Promise<Result<Piece>> {
  await requireMember();
  return change("write", async (db, me) => {
    const area = await findArea(db, input?.areaId);
    await needRoomToday(db, "card", me.id);
    if (!isKey(input.kind, KINDS)) throw new Sorry("Pick what kind of card it is.");
    const isDrawn = input.kind === "sketch" || input.kind === "picture";
    const isLink = !isDrawn && input.kind !== "note";

    const link = isLink ? readLink(line(input.url, LIMITS.url, "the link")) : null;
    if (isLink && !link) throw new Sorry("That doesn't look like a web address. Paste the whole link.");
    if (link && link.url.length > LIMITS.url) throw new Sorry(`Keep the link to ${LIMITS.url} characters.`);
    // The address decides what kind of link it is, not whoever sent it.
    const kind = link?.kind ?? input.kind;

    const title =
      line(input.title, LIMITS.title, "the title") ||
      (link ? link.site.slice(0, LIMITS.title) : { sketch: "Untitled drawing", picture: "Untitled picture" }[kind as string]);
    if (!title) throw new Sorry("Give it a title.");
    const body = paragraph(input.body, LIMITS.body, "the text");
    const color = indexOf(input.color ?? 0, NOTE_COLORS, "a color");

    const picture = input.picture ?? null;
    if (isDrawn && picture === null) throw new Sorry("The picture is missing. Try again.");
    if (picture !== null) {
      // Only your own upload, so nobody can use a picture that someone else sent and never showed.
      const [mine] =
        typeof picture === "string"
          ? await db.select().from(pictures).where(and(eq(pictures.file, picture), eq(pictures.createdBy, me.id)))
          : [];
      if (!mine || kind === "note") throw new Sorry("That picture is missing. Send it again.");
      await refuseTakenAway(db, mine.file);
    }

    const from = Array.isArray(input.from) ? [...new Set(input.from)] : [];
    if (from.length > 12) throw new Sorry("A card can be built on 12 others at most.");
    // Links are only made here, from a new card to older ones, so they can never go round in a circle.
    for (const id of from) await findPiece(db, id);

    const piece = newest(pieces);
    const [[added]] = await write(db, [
      db
        .insert(pieces)
        .values({ areaId: area.id, kind, title, body, url: link?.url ?? null, picture, color, createdBy: me.id })
        .returning({ id: pieces.id }),
      ...from.map((fromId) => db.insert(links).values({ pieceId: piece, fromId })),
      db.insert(stances).values({ pieceId: piece, personId: me.id, stance: 0 }),
      logged(db, me, {
        action: "add", kind: "piece", id: piece, shopId: area.shopId,
        detail: { title, after: body, area: area.name, cardKind: kind, url: link?.url, picture: picture ?? undefined, from },
      }),
    ]);
    return share(db, me, added.id, from.length > 0);
  });
}

export async function editPiece(id: number, input: { title: string; body: string }): Promise<Result<Piece>> {
  await requireMember();
  return change("write", async (db, me) => {
    const piece = await findPiece(db, id);
    if (piece.createdBy !== me.id) throw new Sorry("You can only change your own cards.");
    const title = line(input?.title, LIMITS.title, "the title");
    if (!title) throw new Sorry("Give it a title.");
    const body = paragraph(input.body, LIMITS.body, "the text");
    if (title !== piece.title || body !== piece.body)
      await write(db, [
        db.update(pieces).set({ title, body, editedAt: new Date() }).where(eq(pieces.id, piece.id)),
        logged(db, me, {
          action: "edit", kind: "piece", id: piece.id, shopId: piece.shopId,
          detail: { title: piece.title, before: `${piece.title}\n${piece.body}`, after: `${title}\n${body}` },
        }),
      ]);
    return share(db, me, piece.id, true);
  });
}

export async function setStance(pieceId: number, stance: Stance | null): Promise<Result<Piece>> {
  await requireMember();
  return change("vote", async (db, me) => {
    const piece = await findPiece(db, pieceId);
    const after = stance === null ? null : indexOf(stance, STANCES, "an answer");
    const mine = and(eq(stances.pieceId, piece.id), eq(stances.personId, me.id));
    const [before] = await db.select().from(stances).where(mine);
    if ((before?.stance ?? null) !== after)
      await write(db, [
        after === null
          ? db.delete(stances).where(mine)
          : db
              .insert(stances)
              .values({ pieceId: piece.id, personId: me.id, stance: after })
              .onConflictDoUpdate({
                target: [stances.pieceId, stances.personId],
                set: { stance: after, createdAt: new Date() },
              }),
        logged(db, me, {
          action: "vote", kind: "piece", id: piece.id, shopId: piece.shopId,
          detail: {
            title: piece.title,
            before: before ? STANCES[before.stance] : null,
            after: after === null ? null : STANCES[after],
          },
        }),
      ]);
    return share(db, me, piece.id);
  });
}

export async function addReply(pieceId: number, kind: ReplyKind, body: string): Promise<Result<Piece>> {
  await requireMember();
  return change("write", async (db, me) => {
    const piece = await findPiece(db, pieceId);
    if (!isKey(kind, REPLY_KINDS)) throw new Sorry("Pick what kind of reply it is.");
    const text = line(body, LIMITS.reply, "a reply");
    if (!text) throw new Sorry("Write something first.");
    await needRoomToday(db, "reply", me.id);
    const reply = newest(replies);
    await write(db, [
      db.insert(replies).values({ pieceId: piece.id, kind, body: text, createdBy: me.id }),
      db.insert(replyVotes).values({ replyId: reply, personId: me.id }),
      logged(db, me, {
        action: "add", kind: "reply", id: reply, shopId: piece.shopId,
        detail: { title: piece.title, after: text, replyKind: kind, pieceId: piece.id },
      }),
    ]);
    return share(db, me, piece.id);
  });
}

export async function voteReply(replyId: number, on: boolean): Promise<Result<Piece>> {
  await requireMember();
  return change("vote", async (db, me) => {
    const reply = await findReply(db, replyId);
    const mine = and(eq(replyVotes.replyId, reply.id), eq(replyVotes.personId, me.id));
    const [before] = await db.select().from(replyVotes).where(mine);
    if (Boolean(before) !== Boolean(on))
      await write(db, [
        on ? db.insert(replyVotes).values({ replyId: reply.id, personId: me.id }) : db.delete(replyVotes).where(mine),
        logged(db, me, {
          action: "vote", kind: "reply", id: reply.id, shopId: reply.piece.shopId,
          detail: { title: reply.body, before: before ? "Agree" : null, after: on ? "Agree" : null, pieceId: reply.pieceId },
        }),
      ]);
    return share(db, me, reply.pieceId);
  });
}

/**
 * The words stay the words of whoever wrote the reply. The log says who made it a card.
 * It starts without votes: people agreed with a reply, and nobody may vote "Build it" in their name.
 */
export async function replyToCard(replyId: number): Promise<Result<Piece>> {
  await requireMember();
  return change("write", async (db, me) => {
    const reply = await findReply(db, replyId);
    if (reply.cardId !== null) throw new Sorry("Someone already made a card from this reply.");
    await needRoomToday(db, "card", me.id);
    const isLong = reply.body.length > LIMITS.title;
    const cut = reply.body.slice(0, LIMITS.title - 1).toWellFormed();
    const title = isLong ? `${cut.replace(/\s*\S*$/, "") || cut}…` : reply.body;
    const piece = newest(pieces);
    const [[added]] = await write(db, [
      db
        .insert(pieces)
        .values({
          areaId: reply.piece.areaId, kind: "note", title, body: isLong ? reply.body : "",
          color: { add: 0, worry: 2, ask: 1 }[reply.kind], createdBy: reply.createdBy,
        })
        .returning({ id: pieces.id }),
      db.insert(links).values({ pieceId: piece, fromId: reply.pieceId }),
      db.update(replies).set({ cardId: piece }).where(eq(replies.id, reply.id)),
      logged(db, me, {
        action: "make-card", kind: "piece", id: piece, shopId: reply.piece.shopId,
        detail: { title, after: reply.body, replyId: reply.id, writtenBy: reply.createdBy, from: [reply.pieceId] },
      }),
    ]);
    return share(db, me, added.id, true);
  });
}

export async function carryPiece(pieceId: number, areaId: number): Promise<Result<Piece>> {
  await requireMember();
  return change("write", async (db, me) => {
    const piece = await findPiece(db, pieceId);
    const area = await findArea(db, areaId);
    if (area.shopId === piece.shopId) throw new Sorry("Pick a subsystem in another shop.");
    if (piece.picture) await refuseTakenAway(db, piece.picture);
    await needRoomToday(db, "card", me.id);
    const copy = newest(pieces);
    const { kind, title, body, url, picture, block, color } = piece;
    const [[added]] = await write(db, [
      db
        .insert(pieces)
        .values({ areaId: area.id, kind, title, body, url, picture, block, color, createdBy: me.id })
        .returning({ id: pieces.id }),
      db.insert(links).values({ pieceId: copy, fromId: piece.id }),
      db.insert(stances).values({ pieceId: copy, personId: me.id, stance: 0 }),
      logged(db, me, {
        action: "carry", kind: "piece", id: copy, shopId: area.shopId,
        detail: { title, after: body, area: area.name, from: [piece.id], writtenBy: piece.createdBy },
      }),
    ]);
    return share(db, me, added.id, true);
  });
}

export async function setBlock(pieceId: number, blockId: string | null): Promise<Result<Piece>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const piece = await findPiece(db, pieceId);
    if (blockId !== null && (typeof blockId !== "string" || !getBlock(blockId))) throw new Sorry("Pick a block from the list.");
    if (blockId !== piece.block)
      await write(db, [
        db.update(pieces).set({ block: blockId }).where(eq(pieces.id, piece.id)),
        logged(db, me, {
          action: "block", kind: "piece", id: piece.id, shopId: piece.shopId,
          detail: { title: piece.title, before: getBlock(piece.block)?.name ?? piece.block, after: getBlock(blockId)?.name ?? null },
        }),
      ]);
    return share(db, me, piece.id);
  });
}

/* Shops and subsystems, for leads and admins */

function readSeason(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  // FRC's first season was 1992.
  if (!Number.isInteger(value) || (value as number) < 1992 || (value as number) > 2100)
    throw new Sorry("Pick a season from 1992 to 2100, or none.");
  return value as number;
}

async function readShopName(db: Db, value: unknown, except = 0): Promise<string> {
  const name = line(value, LIMITS.shopName, "the name");
  if (!name) throw new Sorry("Give the shop a name.");
  const [same] = await db
    .select({ id: shops.id })
    .from(shops)
    .where(and(sql`lower(${shops.name}) = lower(${name})`, isNull(shops.archivedAt), ne(shops.id, except)));
  if (same) throw new Sorry(`There already is a shop called ${name}.`);
  return name;
}

async function readAreaName(db: Db, shopId: number, value: unknown, except = 0): Promise<string> {
  const name = line(value, LIMITS.areaName, "the name");
  if (!name) throw new Sorry("Give the subsystem a name.");
  const [same] = await db
    .select({ id: areas.id })
    .from(areas)
    .where(
      and(eq(areas.shopId, shopId), sql`lower(${areas.name}) = lower(${name})`, isNull(areas.archivedAt), ne(areas.id, except)),
    );
  if (same) throw new Sorry(`This shop already has a subsystem called ${name}.`);
  return name;
}

export async function addShop(input: { name: string; season: number | null; areas: string[] }): Promise<Result<Shop>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const name = await readShopName(db, input?.name);
    const season = readSeason(input.season);
    const byName = new Map<string, string>();
    for (const value of Array.isArray(input.areas) ? input.areas.slice(0, 100) : []) {
      const area = line(value, LIMITS.areaName, "each subsystem name");
      if (area && !byName.has(area.toLowerCase())) byName.set(area.toLowerCase(), area);
    }
    const names = [...byName.values()];
    if (names.length > LIMITS.areasPerShop) throw new Sorry(`A shop can have ${LIMITS.areasPerShop} subsystems at most.`);
    const count = await db.$count(shops);
    const shop = newest(shops);
    const [[added]] = await write(db, [
      db.insert(shops).values({ name, season, wall: count % SHOP_WALLS.length, createdBy: me.id }).returning(),
      ...names.map((area, n) =>
        db.insert(areas).values({ shopId: shop, name: area, tint: n % AREA_TINTS.length, createdBy: me.id }),
      ),
      logged(db, me, { action: "add", kind: "shop", id: shop, shopId: shop, detail: { title: name, after: names.join(", ") } }),
    ]);
    await publishShops(db);
    return { id: added.id, name, season, wall: added.wall };
  });
}

export async function editShop(id: number, input: { name: string; season: number | null; wall: number }): Promise<Result<Shop>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const shop = await findShop(db, id);
    const name = await readShopName(db, input?.name, shop.id);
    const season = readSeason(input.season);
    const wall = indexOf(input.wall, SHOP_WALLS, "a wall color");
    const words = (one: { name: string; season: number | null; wall: number }) =>
      `${one.name}, ${one.season ? `season ${one.season}` : "no season"}, wall ${one.wall + 1}`;
    await write(db, [
      db.update(shops).set({ name, season, wall }).where(eq(shops.id, shop.id)),
      logged(db, me, {
        action: "edit", kind: "shop", id: shop.id, shopId: shop.id,
        detail: { title: shop.name, before: words(shop), after: words({ name, season, wall }) },
      }),
    ]);
    await publishShops(db);
    return { id: shop.id, name, season, wall };
  });
}

export async function archiveShop(id: number): Promise<Result> {
  await requireMember();
  return change("lead", async (db, me) => {
    const shop = await findShop(db, id);
    await write(db, [
      db.update(shops).set({ archivedAt: new Date() }).where(eq(shops.id, shop.id)),
      logged(db, me, { action: "archive", kind: "shop", id: shop.id, shopId: shop.id, detail: { title: shop.name } }),
    ]);
    await publishShops(db);
    return null;
  });
}

async function needRoom(db: Db, shopId: number) {
  const count = await db.$count(areas, and(eq(areas.shopId, shopId), isNull(areas.archivedAt)));
  if (count >= LIMITS.areasPerShop) throw new Sorry(`A shop can have ${LIMITS.areasPerShop} subsystems at most.`);
}

export async function addArea(shopId: number, name: string): Promise<Result<Area>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const shop = await findShop(db, shopId);
    const wanted = await readAreaName(db, shop.id, name);
    await needRoom(db, shop.id);
    const tint = (await db.$count(areas, eq(areas.shopId, shop.id))) % AREA_TINTS.length;
    const [[added]] = await write(db, [
      db.insert(areas).values({ shopId: shop.id, name: wanted, tint, createdBy: me.id }).returning(),
      logged(db, me, { action: "add", kind: "area", id: newest(areas), shopId: shop.id, detail: { title: wanted } }),
    ]);
    const area = { id: added.id, shopId: shop.id, name: wanted, tint };
    publishArea(area);
    return area;
  });
}

export async function editArea(id: number, input: { name: string; tint: number }): Promise<Result<Area>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const area = await findArea(db, id);
    const name = await readAreaName(db, area.shopId, input?.name, area.id);
    const tint = indexOf(input.tint, AREA_TINTS, "a color");
    await write(db, [
      db.update(areas).set({ name, tint }).where(eq(areas.id, area.id)),
      logged(db, me, {
        action: "edit", kind: "area", id: area.id, shopId: area.shopId,
        detail: { title: area.name, before: `${area.name}, color ${area.tint + 1}`, after: `${name}, color ${tint + 1}` },
      }),
    ]);
    const changed = { id: area.id, shopId: area.shopId, name, tint };
    publishArea(changed);
    return changed;
  });
}

export async function archiveArea(id: number): Promise<Result> {
  await requireMember();
  return change("lead", async (db, me) => {
    const area = await findArea(db, id);
    await write(db, [
      db.update(areas).set({ archivedAt: new Date() }).where(eq(areas.id, area.id)),
      logged(db, me, { action: "archive", kind: "area", id: area.id, shopId: area.shopId, detail: { title: area.name } }),
    ]);
    tell(area.shopId, { type: "area-gone", id: area.id });
    return null;
  });
}

/** Puts an archived shop or subsystem back, with everything that was in it. */
export async function unarchive(target: { kind: "shop" | "area"; id: number }): Promise<Result> {
  await requireMember();
  return change("lead", async (db, me) => {
    const { kind, id } = target ?? {};
    if (!isId(id) || (kind !== "shop" && kind !== "area")) throw new Sorry("That isn't here any more.");
    if (kind === "shop") {
      const [shop] = await db.select().from(shops).where(eq(shops.id, id));
      if (!shop) throw new Sorry("That shop isn't here any more.");
      if (!shop.archivedAt) return null;
      await readShopName(db, shop.name, shop.id);
      await write(db, [
        db.update(shops).set({ archivedAt: null }).where(eq(shops.id, id)),
        logged(db, me, { action: "restore", kind, id, shopId: id, detail: { title: shop.name } }),
      ]);
      await publishShops(db);
      return null;
    }
    const [area] = await db.select().from(areas).where(eq(areas.id, id));
    if (!area) throw new Sorry("That subsystem isn't here any more.");
    if (!area.archivedAt) return null;
    await readAreaName(db, area.shopId, area.name, area.id);
    await needRoom(db, area.shopId);
    await write(db, [
      db.update(areas).set({ archivedAt: null }).where(eq(areas.id, id)),
      logged(db, me, { action: "restore", kind, id, shopId: area.shopId, detail: { title: area.name } }),
    ]);
    publishArea({ id, shopId: area.shopId, name: area.name, tint: area.tint });
    const inside = await db
      .select({ id: pieces.id })
      .from(pieces)
      .where(and(eq(pieces.areaId, id), isNull(pieces.hiddenAt)));
    for (const piece of inside) await publishPiece(db, me, piece.id);
    return null;
  });
}

/* Builds */

function readParts(value: unknown): BuildPart[] {
  if (!Array.isArray(value) || value.length === 0) throw new Sorry("Snap something on first.");
  if (value.length > LIMITS.buildParts) throw new Sorry(`A build can have ${LIMITS.buildParts} blocks at most.`);
  const slots = new Set<string>();
  return value.map((part: unknown) => {
    const { block: id, knob } = (part ?? {}) as Record<string, unknown>;
    const block = typeof id === "string" ? getBlock(id) : undefined;
    if (!block) throw new Sorry("One of those blocks doesn't exist any more. Take it off and try again.");
    if (slots.has(block.slot)) throw new Sorry("Two blocks are in the same place. Take one off and try again.");
    slots.add(block.slot);
    const at = typeof knob === "number" && Number.isFinite(knob) ? knob : block.start;
    return { block: block.id, knob: Math.round(Math.min(1, Math.max(0, at)) * 1000) / 1000 };
  });
}

export async function saveBuild(shopId: number, name: string, parts: BuildPart[]): Promise<Result<Build>> {
  await requireMember();
  return change("write", async (db, me) => {
    const shop = await findShop(db, shopId);
    const title = line(name, LIMITS.buildName, "the name");
    if (!title) throw new Sorry("Give your build a name.");
    const list = readParts(parts);
    await needRoomToday(db, "build", me.id);
    const build = newest(builds);
    const [[added]] = await write(db, [
      db.insert(builds).values({ shopId: shop.id, name: title, parts: list, createdBy: me.id }).returning({ id: builds.id }),
      db.insert(buildVotes).values({ buildId: build, personId: me.id }),
      logged(db, me, {
        action: "add", kind: "build", id: build, shopId: shop.id,
        detail: { title, after: list.map((part) => getBlock(part.block)?.name).join(", ") },
      }),
    ]);
    return shareBuild(db, me, added.id, shop.id);
  });
}

export async function voteBuild(id: number, on: boolean): Promise<Result<Build>> {
  await requireMember();
  return change("vote", async (db, me) => {
    const build = await findBuild(db, id);
    const mine = and(eq(buildVotes.buildId, build.id), eq(buildVotes.personId, me.id));
    const [before] = await db.select().from(buildVotes).where(mine);
    if (Boolean(before) !== Boolean(on))
      await write(db, [
        on ? db.insert(buildVotes).values({ buildId: build.id, personId: me.id }) : db.delete(buildVotes).where(mine),
        logged(db, me, {
          action: "vote", kind: "build", id: build.id, shopId: build.shopId,
          detail: { title: build.name, before: before ? "Vote" : null, after: on ? "Vote" : null },
        }),
      ]);
    return shareBuild(db, me, build.id, build.shopId);
  });
}

/* Hiding and flagging */

const TABLES = { piece: pieces, reply: replies, build: builds } as const;

/** A card, reply or build, hidden or not. */
async function findTarget(db: Db, target: Target) {
  const { kind, id } = target ?? {};
  if (!isKey(kind, TABLES) || !isId(id)) throw new Sorry("That isn't here any more.");
  const hiding = (table: (typeof TABLES)[typeof kind]) => ({
    createdBy: table.createdBy, hiddenAt: table.hiddenAt, hiddenBy: table.hiddenBy,
  });
  const [found] =
    kind === "build"
      ? await db
          .select({ ...hiding(builds), title: builds.name, text: sql<string>`''`, shopId: builds.shopId, pieceId: sql<number>`0` })
          .from(builds)
          .where(eq(builds.id, id))
      : kind === "piece"
        ? await db
            .select({ ...hiding(pieces), title: pieces.title, text: pieces.body, shopId: areas.shopId, pieceId: pieces.id })
            .from(pieces)
            .innerJoin(areas, eq(areas.id, pieces.areaId))
            .where(eq(pieces.id, id))
        : await db
            .select({ ...hiding(replies), title: replies.body, text: sql<string>`''`, shopId: areas.shopId, pieceId: pieces.id })
            .from(replies)
            .innerJoin(pieces, eq(pieces.id, replies.pieceId))
            .innerJoin(areas, eq(areas.id, pieces.areaId))
            .where(eq(replies.id, id));
  if (!found) throw new Sorry("That isn't here any more.");
  return { ...found, kind, id };
}

type Found = Awaited<ReturnType<typeof findTarget>>;
const publishTarget = (db: Db, me: Asker, { kind, id, pieceId, shopId }: Found) =>
  kind === "build" ? publishBuild(db, me, id, shopId) : publishPiece(db, me, pieceId, kind === "piece");

export async function hide(target: Target, why: string): Promise<Result> {
  await requireMember();
  return change("hide", async (db, me) => {
    const found = await findTarget(db, target);
    const isMine = found.createdBy === me.id;
    if (found.hiddenAt && !me.isLead) throw new Sorry("That isn't here any more.");
    if (!me.isLead && !isMine) throw new Sorry("Only leads can hide what someone else made. You can flag it for them.");
    // Hiding something its author already hid makes it a lead's decision, so the author can't bring it back.
    if (found.hiddenAt && found.hiddenBy !== found.createdBy) return null;
    const reason = line(why, LIMITS.why, "the reason");
    const table = TABLES[found.kind];
    const flaggers = me.isLead ? await findFlaggers(db, [found]) : [];
    await write(db, [
      db
        .update(table)
        .set({ hiddenAt: new Date(), hiddenBy: me.id, hiddenWhy: reason || null })
        .where(eq(table.id, found.id)),
      ...(me.isLead ? [closeFlags(db, me, found)] : []),
      logged(db, me, {
        action: "hide", kind: found.kind, id: found.id, shopId: found.shopId,
        detail: { title: found.title, before: found.text || undefined, why: reason || undefined, writtenBy: found.createdBy, pieceId: found.pieceId || undefined },
      }),
    ]);
    await publishTarget(db, me, found);
    if (!isMine) await tellNotices(db, found.createdBy, [found.shopId]);
    if (flaggers.length > 0) await publishSettled(db, flaggers, found.shopId);
    return null;
  });
}

export async function restore(target: Target): Promise<Result> {
  await requireMember();
  return change("hide", async (db, me) => {
    const found = await findTarget(db, target);
    if (!me.isLead && (found.createdBy !== me.id || found.hiddenBy !== me.id))
      throw new Sorry("Only leads can put that back.");
    if (!found.hiddenAt) return null;
    const table = TABLES[found.kind];
    await write(db, [
      db.update(table).set({ hiddenAt: null, hiddenBy: null, hiddenWhy: null }).where(eq(table.id, found.id)),
      logged(db, me, {
        action: "restore", kind: found.kind, id: found.id, shopId: found.shopId,
        detail: { title: found.title, writtenBy: found.createdBy, pieceId: found.pieceId || undefined },
      }),
    ]);
    await publishTarget(db, me, found);
    if (found.hiddenBy !== found.createdBy) await tellNotices(db, found.createdBy, [found.shopId]);
    return null;
  });
}

/** Whose things a lead is about to sweep, if they may. */
async function findSwept(db: Db, me: Asker, id: unknown) {
  const person = isId(id) ? await findPerson(db, id) : undefined;
  if (!person) throw new Sorry("That person has never been here.");
  if (!canSweep(me, person.role))
    throw new Sorry(me.role === "admin" ? "You can't do that to an admin." : "Only an admin can do that to a lead.");
  return person;
}

/** Hides every card, reply and build this person posted since then, or ever. Answers with how many. */
export async function hideAllBy(personId: number, since: number | null, why: string): Promise<Result<number>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const person = await findSwept(db, me, personId);
    const isTime = typeof since === "number" && Number.isFinite(since) && since >= 0 && since <= Date.now();
    if (since !== null && !isTime) throw new Sorry("Pick how far back to go.");
    const count = await sweep(db, me, person, since === null ? null : new Date(since), line(why, LIMITS.why, "the reason"));
    if (count === 0) throw new Sorry("There is nothing left to hide.");
    return count;
  });
}

/** Undoes one hideAllBy, by the number of its line in the log. Leaves alone what someone hid or put back since. */
export async function restoreAllBy(personId: number, sweepId: number): Promise<Result<number>> {
  await requireMember();
  return change("lead", async (db, me) => {
    const person = await findSwept(db, me, personId);
    const found = (await loadSweeps(db, person.id)).find(({ id }) => id === sweepId);
    if (!found) throw new Sorry("That is already put back.");
    return undoSweep(db, me, person, found);
  });
}

const openFlags = (target: Target) =>
  and(eq(flags.targetKind, target.kind), eq(flags.targetId, target.id), isNull(flags.doneAt));

const closeFlags = (db: Db, me: Asker, target: Target) =>
  db.update(flags).set({ doneAt: new Date(), doneBy: me.id }).where(openFlags(target));

/** For whoever flagged something that a lead just settled, and for leads. */
async function publishSettled(db: Db, flaggers: number[], shopId: number) {
  for (const id of flaggers) await tellFlagged(db, id, [shopId]);
  await tellOpenFlags(db);
}

export async function flag(target: Target, why: string): Promise<Result> {
  await requireMember();
  return change("flag", async (db, me) => {
    const found = await findTarget(db, target);
    if (found.hiddenAt) throw new Sorry("That isn't here any more.");
    if (found.kind === "reply") await findPiece(db, found.pieceId);
    const reason = line(why, LIMITS.why, "the reason");
    const [before] = await db
      .select({ id: flags.id })
      .from(flags)
      .where(and(openFlags(found), eq(flags.createdBy, me.id)));
    if (before) throw new Sorry("You already told a lead about this.");
    await write(db, [
      db.insert(flags).values({ targetKind: found.kind, targetId: found.id, why: reason, createdBy: me.id }),
      logged(db, me, {
        action: "flag", kind: found.kind, id: found.id, shopId: found.shopId,
        detail: { title: found.title, why: reason || undefined, writtenBy: found.createdBy, pieceId: found.pieceId || undefined },
      }),
    ]);
    await tellFlagged(db, me.id, [found.shopId]);
    await tellOpenFlags(db);
    return null;
  });
}

/** A lead looked and it is fine. Closes every open flag on the same thing. */
export async function finishFlag(id: number): Promise<Result> {
  await requireMember();
  return change("lead", async (db, me) => {
    const [one] = isId(id) ? await db.select().from(flags).where(eq(flags.id, id)) : [];
    if (!one) throw new Sorry("That flag isn't here any more.");
    if (one.doneAt) return null;
    const found = await findTarget(db, { kind: one.targetKind, id: one.targetId });
    const flaggers = await findFlaggers(db, [found]);
    await write(db, [
      closeFlags(db, me, found),
      logged(db, me, {
        action: "finish-flag", kind: found.kind, id: found.id, shopId: found.shopId,
        detail: { title: found.title, why: one.why || undefined, writtenBy: found.createdBy, pieceId: found.pieceId || undefined },
      }),
    ]);
    await publishSettled(db, flaggers, found.shopId);
    return null;
  });
}
