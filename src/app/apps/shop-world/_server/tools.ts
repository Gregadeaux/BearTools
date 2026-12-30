import "server-only";
import { and, eq, gte, isNull } from "drizzle-orm";
import {
  shopWorldBuilds as builds,
  shopWorldBuildVotes as buildVotes,
  shopWorldPictures as pictures,
  shopWorldPieces as pieces,
  shopWorldReplies as replies,
  shopWorldReplyVotes as replyVotes,
  shopWorldShops as shops,
  shopWorldStances as stances,
} from "../_db/schema";
import { getBlock } from "../_lib/blocks";
import { family, type Family } from "../_lib/ideas";
import {
  KINDS, REPLY_KINDS, type Area, type Build, type Kind, type Piece, type Shop,
} from "../_lib/types";
import { isId, Sorry } from "./check";
import { loadAreas, loadBuilds, loadPeople, loadPieces, loadShops } from "./data";
import { openPicture } from "./pictures";
import type { Db } from "./store";

// What Claude can look up. It only reads, and hidden things don't exist here, not even for a lead's Claude:
// what it is told can end up anywhere.

const number = (description: string) => ({ type: "integer", minimum: 1, description });
const text = (description: string) => ({ type: "string", maxLength: 200, description });
const SHOP = number("Only this shop, by its id from list_shops.");
const SUBSYSTEM = text('Only this subsystem: its id, or its name such as "Intake", which finds it in every shop.');
const PERSON = text("Only things this person made or said, by (part of) their name.");
const PAGE = number("Which page of the answer. Starts at 1.");
const readOnly = { readOnlyHint: true, openWorldHint: false };

const tool = (
  name: string,
  title: string,
  description: string,
  properties: Record<string, object>,
  required: string[] = [],
) => ({
  name,
  title,
  description,
  inputSchema: { type: "object", properties, required, additionalProperties: false },
  annotations: { title, ...readOnly },
});

export const TOOLS = [
  tool(
    "list_shops",
    "List shops",
    "List the team's shops, such as one per season, with how much is in each. Start here to get a shop's id.",
    {},
  ),
  tool(
    "get_shop",
    "Get a shop",
    "One shop at a glance: every subsystem with its ideas counted, how many questions are still open, and the ideas most people want to build, plus the top robots from the snap bench. Follow up with get_idea or search_ideas.",
    { shop: number("The shop's id, from list_shops.") },
    ["shop"],
  ),
  tool(
    "search_ideas",
    "Search ideas",
    "Find ideas by words, shop, subsystem, person or kind of card. An idea is a first card plus everything built on it; the words may be in any of its cards or replies. Without words, the most wanted ideas come first. Returns idea ids for get_idea.",
    {
      words: text("Words to look for. All of them must be somewhere in the idea."),
      shop: SHOP,
      subsystem: SUBSYSTEM,
      person: PERSON,
      kind: { type: "string", enum: Object.keys(KINDS), description: "Only ideas with this kind of card in them. sketch is a drawing made on the site." },
      needs_answers: { type: "boolean", description: "Only ideas where people asked questions." },
      has_model: { type: "boolean", description: "Only ideas with a 3D model: an Onshape link or a block on the snap bench." },
      page: PAGE,
    },
  ),
  tool(
    "get_idea",
    "Get an idea",
    "Everything about one idea: every card with who made it and when, its text and links, who voted what, every reply with who agrees, and what each card was built on and led to. Pass the id of any card in it. Read this before summing up or judging an idea.",
    { idea: number("The id of an idea or of any card in it."), page: PAGE },
    ["idea"],
  ),
  tool(
    "get_picture",
    "Get a picture",
    "See the drawing or photo on one card. Use it when get_idea says a card has a picture and what it shows matters.",
    { card: number("The card's id, from get_idea.") },
    ["card"],
  ),
  tool(
    "recent_updates",
    "Recent updates",
    "What happened lately: new ideas and cards, replies, builds, and votes added up per card. For the last 7 days unless you say otherwise. Newest first.",
    {
      days: { type: "integer", minimum: 1, maximum: 366, description: "How many days back. Use this or since." },
      since: text("From this moment on, as a date or time such as 2026-12-01 or 2026-12-01T15:00:00Z."),
      shop: SHOP,
      subsystem: SUBSYSTEM,
      person: PERSON,
    },
  ),
];

type Args = Record<string, unknown>;
export type Answer = { json: unknown } | { image: Exclude<Awaited<ReturnType<typeof openPicture>>, null | string>; type: string; about: string };

function readNumber(args: Args, name: string): number | undefined {
  const value = args[name];
  if (value === undefined || value === null) return undefined;
  const id = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
  if (!isId(id)) throw new Sorry(`"${name}" must be a whole number of 1 or more.`);
  return id;
}

function readText(args: Args, name: string): string | undefined {
  const value = args[name];
  if (value === undefined || value === null || value === "") return undefined;
  const given = typeof value === "number" ? String(value) : value;
  if (typeof given !== "string" || given.length > 200) throw new Sorry(`"${name}" must be text of up to 200 characters.`);
  return given.trim() || undefined;
}

/** Everything that isn't hidden or archived, in every shop. The team's whole collection fits in memory many times over. */
type Everything = {
  shops: Shop[];
  areas: Map<number, Area>;
  shopName: Map<number, string>;
  pieces: Piece[];
  tree: Family;
  names: Map<number, string>;
  origin: string;
};

async function loadEverything(db: Db, origin: string): Promise<Everything> {
  const [shopList, areas, { pieces: list }, people] = await Promise.all([
    loadShops(db),
    loadAreas(db),
    loadPieces(db, undefined, false),
    loadPeople(db),
  ]);
  return {
    shops: shopList,
    areas: new Map(areas.filter(({ shopId }) => shopList.some(({ id }) => id === shopId)).map((area) => [area.id, area])),
    shopName: new Map(shopList.map(({ id, name }) => [id, name])),
    pieces: list,
    tree: family(list),
    names: new Map(people.map(({ id, name }) => [id, name])),
    origin,
  };
}

const plain = (value: string) => value.toLowerCase().normalize("NFKD").replace(/\p{M}/gu, "").replace(/[’‘]/g, "'");
const short = (value: string, most: number) =>
  value.length > most ? `${value.slice(0, most).toWellFormed().trimEnd()}…` : value;
const day = (at: number) => new Date(at).toISOString().slice(0, 16) + "Z";

const nameOf = (all: Everything, id: number) => all.names.get(id) ?? "Someone";
const shopOf = (all: Everything, piece: Piece) => all.areas.get(piece.areaId)?.shopId ?? 0;
const linkTo = (all: Everything, piece: Piece) =>
  `${all.origin}/apps/shop-world?shop=${shopOf(all, piece)}&idea=${all.tree.root(piece).id}`;
const placeOf = (all: Everything, piece: Piece) => ({
  shop: all.shopName.get(shopOf(all, piece)),
  subsystem: all.areas.get(piece.areaId)?.name,
});
const counts = ({ votes }: Piece) => ({ buildIt: votes[0].length, notSure: votes[1].length, problem: votes[2].length });
const questionsIn = (pile: Piece[]) =>
  pile.reduce((sum, piece) => sum + piece.replies.filter(({ kind }) => kind === "ask").length, 0);
const hasModel = (piece: Piece) => piece.block !== null || piece.kind === "onshape";

function ideaLine(all: Everything, root: Piece) {
  const pile = all.tree.pile(root);
  return {
    idea: root.id,
    title: root.title,
    by: nameOf(all, root.by),
    votes: counts(root),
    cards: pile.length,
    questions: questionsIn(pile),
    ...(pile.some(hasModel) && { hasModel: true }),
  };
}

const buildLine = (all: Everything, build: Build) => ({
  name: build.name,
  by: nameOf(all, build.by),
  votes: build.votes.length,
  blocks: build.parts.map((part) => getBlock(part.block)?.name ?? part.block),
});

function findShop(all: Everything, args: Args): Shop | undefined {
  const id = readNumber(args, "shop");
  if (id === undefined) return undefined;
  const shop = all.shops.find((one) => one.id === id);
  if (shop) return shop;
  const list = all.shops.map((one) => `${one.id} (${one.name})`).join(", ");
  throw new Sorry(`There is no shop ${id}. ${list ? `The shops are ${list}.` : "There are no shops yet."}`);
}

/** The subsystems someone asked for, or undefined for all. */
function findAreas(all: Everything, args: Args, shop: Shop | undefined): Set<number> | undefined {
  const wanted = readText(args, "subsystem");
  const inShop = [...all.areas.values()].filter((area) => !shop || area.shopId === shop.id);
  if (!wanted) return shop && new Set(inShop.map(({ id }) => id));
  const found = inShop.filter((area) => String(area.id) === wanted || plain(area.name) === plain(wanted));
  if (found.length > 0) return new Set(found.map(({ id }) => id));
  const list = [...new Set(inShop.map(({ name }) => name))].join(", ");
  throw new Sorry(`There is no subsystem "${wanted}" here. ${list ? `There are: ${list}.` : "There are none yet."}`);
}

function findPeople(all: Everything, args: Args): Set<number> | undefined {
  const wanted = readText(args, "person");
  if (!wanted) return undefined;
  const people = [...all.names];
  const exact = people.filter(([, name]) => plain(name) === plain(wanted));
  const found = exact.length > 0 ? exact : people.filter(([, name]) => plain(name).includes(plain(wanted)));
  if (found.length === 0) throw new Sorry(`Nobody called "${wanted}" has been in Shop World.`);
  return new Set(found.map(([id]) => id));
}

function findCard(all: Everything, args: Args, name: string): Piece {
  const id = readNumber(args, name);
  const piece = id === undefined ? undefined : all.tree.get(id);
  if (!piece) throw new Sorry(`There is no card ${id ?? ""} here. Use an id from search_ideas or get_idea.`);
  return piece;
}

function pageOf<T>(list: T[], args: Args, size: number) {
  const page = readNumber(args, "page") ?? 1;
  const pages = Math.max(1, Math.ceil(list.length / size));
  if (page > pages) throw new Sorry(`There are only ${pages} pages.`);
  return { items: list.slice((page - 1) * size, page * size), where: { page, pages } };
}

async function listShops(db: Db, all: Everything) {
  const shown = await db.select({ shopId: builds.shopId }).from(builds).where(isNull(builds.hiddenAt));
  return {
    shops: all.shops.map((shop) => {
      const mine = all.pieces.filter((piece) => shopOf(all, piece) === shop.id);
      const inIt = new Set(mine.flatMap((piece) => [piece.by, ...piece.votes.flat(), ...piece.replies.map(({ by }) => by)]));
      return {
        shop: shop.id,
        name: shop.name,
        season: shop.season,
        subsystems: [...all.areas.values()].filter((area) => area.shopId === shop.id).map(({ name }) => name),
        ideas: mine.filter((piece) => all.tree.root(piece) === piece).length,
        cards: mine.length,
        builds: shown.filter(({ shopId }) => shopId === shop.id).length,
        peopleWhoJoinedIn: inIt.size,
        lastNewCard: mine.length > 0 ? day(Math.max(...mine.map(({ at }) => at))) : null,
        url: `${all.origin}/apps/shop-world?shop=${shop.id}`,
      };
    }),
  };
}

async function getShop(db: Db, all: Everything, args: Args) {
  const shop = findShop(all, args);
  if (!shop) throw new Sorry('Say which "shop", by its id from list_shops.');
  const buildList = await loadBuilds(db, eq(builds.shopId, shop.id), false);
  return {
    shop: shop.id,
    name: shop.name,
    season: shop.season,
    url: `${all.origin}/apps/shop-world?shop=${shop.id}`,
    subsystems: [...all.areas.values()]
      .filter((area) => area.shopId === shop.id)
      .map((area) => {
        const ideas = all.tree.ideas(area.id);
        const cards = all.pieces.filter((piece) => piece.areaId === area.id);
        return {
          subsystem: area.id,
          name: area.name,
          ideas: ideas.length,
          cards: cards.length,
          questions: questionsIn(cards),
          topIdeas: ideas.slice(0, 5).map((root) => ideaLine(all, root)),
          url: `${all.origin}/apps/shop-world?shop=${shop.id}&area=${area.id}`,
        };
      }),
    builds: buildList.length,
    topBuilds: buildList
      .sort((a, b) => b.votes.length - a.votes.length)
      .slice(0, 5)
      .map((build) => buildLine(all, build)),
  };
}

function searchIdeas(all: Everything, args: Args) {
  const shop = findShop(all, args);
  const inAreas = findAreas(all, args, shop);
  const people = findPeople(all, args);
  const kind = readText(args, "kind");
  if (kind && !Object.hasOwn(KINDS, kind)) throw new Sorry(`"kind" must be one of: ${Object.keys(KINDS).join(", ")}.`);
  const words = plain(readText(args, "words") ?? "").split(/\s+/).filter(Boolean);

  const found = all.pieces
    .filter((piece) => all.tree.root(piece) === piece && (!inAreas || inAreas.has(piece.areaId)))
    .flatMap((root) => {
      const pile = all.tree.pile(root);
      if (kind && !pile.some((piece) => piece.kind === (kind as Kind))) return [];
      if (args.needs_answers === true && questionsIn(pile) === 0) return [];
      if (args.has_model === true && !pile.some(hasModel)) return [];
      if (people && !pile.some((piece) => people.has(piece.by) || piece.replies.some(({ by }) => people.has(by)))) return [];
      const places = pile.flatMap((piece) => [
        { card: piece.id, title: piece.title, text: piece.body, all: plain(`${piece.title} ${piece.body} ${piece.url ?? ""}`) },
        ...piece.replies.map(({ body }) => ({ card: piece.id, title: `Reply on ${piece.title}`, text: body, all: plain(body) })),
      ]);
      if (!words.every((word) => places.some((place) => place.all.includes(word)))) return [];
      const inTitle = words.filter((word) => plain(root.title).includes(word)).length;
      const matches = places
        .map((place) => ({ place, hits: words.filter((word) => place.all.includes(word)).length }))
        .filter(({ hits }) => hits > 0)
        .sort((a, b) => b.hits - a.hits);
      return [{ root, score: inTitle * 2 + (matches[0]?.hits ?? 0), matches }];
    })
    .sort((a, b) => b.score - a.score || b.root.votes[0].length - a.root.votes[0].length || b.root.at - a.root.at);

  const { items, where } = pageOf(found, args, 10);
  return {
    found: found.length,
    ...where,
    ideas: items.map(({ root, matches }) => ({
      ...ideaLine(all, root),
      ...placeOf(all, root),
      text: short(root.body, 200),
      ...(matches.length > 0 && {
        matches: matches.slice(0, 3).map(({ place }) => ({ card: place.card, title: place.title, text: short(place.text, 160) })),
      }),
      url: linkTo(all, root),
    })),
  };
}

const MOST_REPLIES = 40;

function getIdea(all: Everything, args: Args) {
  const root = all.tree.root(findCard(all, args, "idea"));
  const { items, where } = pageOf(all.tree.pile(root), args, 12);
  const names = (ids: number[]) => ids.map((id) => nameOf(all, id));
  const near = (id: number) => {
    const piece = all.tree.get(id);
    if (!piece) return [];
    const isElsewhere = piece.areaId !== root.areaId;
    return [{ card: id, title: piece.title, ...(isElsewhere && placeOf(all, piece)) }];
  };
  return {
    idea: root.id,
    title: root.title,
    ...placeOf(all, root),
    url: linkTo(all, root),
    cards: all.tree.pile(root).length,
    ...where,
    details: items.map((piece) => {
      const best = [...piece.replies].sort((a, b) => b.votes.length - a.votes.length);
      return {
        card: piece.id,
        kind: KINDS[piece.kind],
        title: piece.title,
        text: piece.body,
        by: nameOf(all, piece.by),
        at: day(piece.at),
        ...(piece.editedAt && { edited: day(piece.editedAt) }),
        ...(piece.url && { link: piece.url }),
        ...(piece.picture && { picture: `Call get_picture with card ${piece.id}, or open ${all.origin}${piece.picture} while signed in.` }),
        ...(piece.block && { snapBenchBlock: getBlock(piece.block)?.name ?? piece.block }),
        builtOn: piece.from.flatMap(near),
        ledTo: all.tree.kids(piece.id).flatMap(({ id }) => near(id)),
        votes: { buildIt: names(piece.votes[0]), notSure: names(piece.votes[1]), problem: names(piece.votes[2]) },
        replies: best.slice(0, MOST_REPLIES).map((reply) => ({
          kind: REPLY_KINDS[reply.kind].one,
          text: reply.body,
          by: nameOf(all, reply.by),
          at: day(reply.at),
          agree: names(reply.votes),
          ...(reply.cardId && all.tree.get(reply.cardId) && { becameCard: reply.cardId }),
        })),
        ...(best.length > MOST_REPLIES && { moreReplies: best.length - MOST_REPLIES }),
      };
    }),
  };
}

const DAY_MS = 86_400_000;
const MOST_UPDATES = 25;

function readSince(args: Args): Date {
  const since = readText(args, "since");
  if (since) {
    const at = new Date(since);
    if (Number.isNaN(at.getTime())) throw new Sorry('"since" must be a date or time, such as 2026-12-01.');
    return at;
  }
  const days = readNumber(args, "days") ?? 7;
  return new Date(Date.now() - Math.min(days, 366) * DAY_MS);
}

async function recentUpdates(db: Db, all: Everything, args: Args) {
  const since = readSince(args);
  const shop = findShop(all, args);
  const inAreas = findAreas(all, args, shop);
  const people = findPeople(all, args);
  const from = since.getTime();
  const isTheirs = (id: number) => !people || people.has(id);
  const here = all.pieces.filter((piece) => !inAreas || inAreas.has(piece.areaId));

  const cards = here.filter((piece) => piece.at >= from && isTheirs(piece.by)).sort((a, b) => b.at - a.at);
  const said = here
    .flatMap((piece) => piece.replies.map((reply) => ({ piece, reply })))
    .filter(({ reply }) => reply.at >= from && isTheirs(reply.by))
    .sort((a, b) => b.reply.at - a.reply.at);

  const [votes, agreed, buildList, buildVoteRows] = await Promise.all([
    db.select().from(stances).where(gte(stances.createdAt, since)),
    db
      .select({ pieceId: replies.pieceId, personId: replyVotes.personId })
      .from(replyVotes)
      .innerJoin(replies, eq(replies.id, replyVotes.replyId))
      .where(and(gte(replyVotes.createdAt, since), isNull(replies.hiddenAt))),
    // Builds belong to a shop, not to a subsystem.
    readText(args, "subsystem")
      ? []
      : loadBuilds(db, and(gte(builds.createdAt, since), shop && eq(builds.shopId, shop.id)), false),
    db
      .select({ personId: buildVotes.personId })
      .from(buildVotes)
      .innerJoin(builds, eq(builds.id, buildVotes.buildId))
      .innerJoin(shops, eq(shops.id, builds.shopId))
      .where(and(gte(buildVotes.createdAt, since), isNull(builds.hiddenAt), isNull(shops.archivedAt))),
  ]);
  const cardIds = new Set(here.map(({ id }) => id));
  const tally = new Map<number, [number, number, number]>();
  for (const { pieceId, personId, stance } of votes) {
    if (!cardIds.has(pieceId) || !isTheirs(personId)) continue;
    const row = tally.get(pieceId) ?? [0, 0, 0];
    row[stance as 0 | 1 | 2] += 1;
    tally.set(pieceId, row);
  }
  const voted = [...tally].sort(([, a], [, b]) => b[0] + b[1] + b[2] - (a[0] + a[1] + a[2]));
  const newBuilds = buildList.filter((build) => isTheirs(build.by)).sort((a, b) => b.at - a.at);
  const more = (list: unknown[], name: string) => list.length > MOST_UPDATES && { [name]: list.length - MOST_UPDATES };

  return {
    since: since.toISOString(),
    totals: {
      newIdeas: cards.filter((piece) => all.tree.root(piece) === piece).length,
      newCards: cards.length,
      replies: said.length,
      votesOnCards: [...tally.values()].flat().reduce((a, b) => a + b, 0),
      agreedWithReplies: agreed.filter((row) => cardIds.has(row.pieceId) && isTheirs(row.personId)).length,
      builds: newBuilds.length,
      ...(!shop && { votesOnBuilds: buildVoteRows.filter((row) => isTheirs(row.personId)).length }),
    },
    cards: cards.slice(0, MOST_UPDATES).map((piece) => {
      const root = all.tree.root(piece);
      return {
        card: piece.id,
        ...(root === piece ? { isNewIdea: true } : { idea: root.id, inIdea: root.title }),
        title: piece.title,
        kind: KINDS[piece.kind],
        by: nameOf(all, piece.by),
        at: day(piece.at),
        ...placeOf(all, piece),
        text: short(piece.body, 200),
        url: linkTo(all, piece),
      };
    }),
    ...more(cards, "moreCards"),
    replies: said.slice(0, MOST_UPDATES).map(({ piece, reply }) => ({
      card: piece.id,
      onCard: piece.title,
      kind: REPLY_KINDS[reply.kind].one,
      text: reply.body,
      by: nameOf(all, reply.by),
      at: day(reply.at),
      agree: reply.votes.length,
    })),
    ...more(said, "moreReplies"),
    votes: voted.slice(0, MOST_UPDATES).flatMap(([id, [buildIt, notSure, problem]]) => {
      const piece = all.tree.get(id);
      return piece ? [{ card: id, title: piece.title, buildIt, notSure, problem }] : [];
    }),
    ...more(voted, "moreVotedCards"),
    builds: newBuilds.slice(0, MOST_UPDATES).map((build) => ({ ...buildLine(all, build), at: day(build.at) })),
    ...(cards.length + said.length > 2 * MOST_UPDATES && {
      note: "For more, ask for a shorter time, one subsystem or one person.",
    }),
  };
}

/** Claude refuses pictures of more than 5 MB once they are packed as text, which makes them a third bigger. */
const MOST_PICTURE_BYTES = 3_500_000;

async function getPicture(db: Db, all: Everything, args: Args, signal: AbortSignal): Promise<Answer> {
  const piece = findCard(all, args, "card");
  if (!piece.picture) throw new Sorry(`"${piece.title}" has no picture.`);
  const [found] = await db
    .select({ file: pictures.file, type: pictures.type, bytes: pictures.bytes })
    .from(pictures)
    .innerJoin(pieces, eq(pieces.picture, pictures.file))
    .where(eq(pieces.id, piece.id));
  if (found && found.bytes > MOST_PICTURE_BYTES)
    throw new Sorry(`This picture is too big to send. A signed-in person can open ${all.origin}${piece.picture}.`);
  const image = found && (await openPicture(found.file, "claude", signal));
  if (image === "busy") throw new Sorry("Too many pictures were asked for at once. Try again in a moment.");
  if (!image) throw new Sorry("The file of this picture is missing.");
  return { image, type: found.type, about: `"${piece.title}" by ${nameOf(all, piece.by)}, card ${piece.id}` };
}

/** Null when there is no such tool. Throws Sorry for a mistake the caller can fix. */
export async function callTool(db: Db, origin: string, name: string, given: unknown, signal: AbortSignal): Promise<Answer | null> {
  const known = TOOLS.find((one) => one.name === name);
  if (!known) return null;
  if (given !== undefined && given !== null && (typeof given !== "object" || Array.isArray(given)))
    throw new Sorry("The arguments must be an object.");
  const args = (given ?? {}) as Args;
  const strange = Object.keys(args).find((key) => !Object.hasOwn(known.inputSchema.properties, key));
  if (strange) throw new Sorry(`${name} has no "${strange}". It takes: ${Object.keys(known.inputSchema.properties).join(", ") || "nothing"}.`);

  const all = await loadEverything(db, origin);
  switch (name) {
    case "list_shops":
      return { json: await listShops(db, all) };
    case "get_shop":
      return { json: await getShop(db, all, args) };
    case "search_ideas":
      return { json: searchIdeas(all, args) };
    case "get_idea":
      return { json: getIdea(all, args) };
    case "get_picture":
      return getPicture(db, all, args, signal);
    default:
      return { json: await recentUpdates(db, all, args) };
  }
}
