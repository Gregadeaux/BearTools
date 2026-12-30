import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Every row says who made it, and nothing is ever deleted: things are hidden, and shop_world_log
// keeps who did what. That is how a lead can find and undo bad behavior.
const now = sql`(unixepoch())`;
const madeAt = () => integer("created_at", { mode: "timestamp" }).notNull().default(now);
const madeBy = () => integer("created_by").notNull().references(() => shopWorldPeople.id);
const hidden = () => ({
  hiddenAt: integer("hidden_at", { mode: "timestamp" }),
  hiddenBy: integer("hidden_by").references(() => shopWorldPeople.id),
  hiddenWhy: text("hidden_why"),
});

/** Everyone who has opened the app. Roles and approval stay with BearParts; this only remembers who a number is. */
export const shopWorldPeople = sqliteTable("shop_world_people", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  /** Their account on BearParts. It never leaves the server. */
  memberId: text("member_id").notNull().unique(),
  /** The name BearParts had when they last came by. */
  name: text("name").notNull(),
  role: text("role", { enum: ["student", "lead", "admin"] }).notNull(),
  /** Their bear's outfit, as JSON. See _lib/look.ts. */
  look: text("look", { mode: "json" }).$type<unknown>(),
  createdAt: madeAt(),
  seenAt: integer("seen_at", { mode: "timestamp" }).notNull().default(now),
});

export const shopWorldShops = sqliteTable("shop_world_shops", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  /** The FRC season it is for, if any. It goes on the sign and decides which blocks come first on the bench. */
  season: integer("season"),
  /** Which wall color, an index into SHOP_WALLS. */
  wall: integer("wall").notNull().default(0),
  createdBy: madeBy(),
  createdAt: madeAt(),
  archivedAt: integer("archived_at", { mode: "timestamp" }),
});

/** Subsystems. */
export const shopWorldAreas = sqliteTable(
  "shop_world_areas",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    shopId: integer("shop_id").notNull().references(() => shopWorldShops.id),
    name: text("name").notNull(),
    /** Which color, an index into AREA_TINTS. */
    tint: integer("tint").notNull().default(0),
    createdBy: madeBy(),
    createdAt: madeAt(),
    archivedAt: integer("archived_at", { mode: "timestamp" }),
  },
  (t) => [index("shop_world_areas_shop").on(t.shopId)],
);

/** One card: a note, drawing, picture, link or model. An idea is a card that nothing in its own subsystem led to, plus all that grew from it. */
export const shopWorldPieces = sqliteTable(
  "shop_world_pieces",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    areaId: integer("area_id").notNull().references(() => shopWorldAreas.id),
    kind: text("kind", {
      enum: ["note", "sketch", "picture", "link", "video", "onshape", "claude", "chatgpt"],
    }).notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    url: text("url"),
    /** A file name in shop_world_pictures. */
    picture: text("picture").references(() => shopWorldPictures.file),
    /** The model in _blocks this became, once a code change added it. */
    block: text("block"),
    /** Note color, an index into NOTE_COLORS. */
    color: integer("color").notNull().default(0),
    createdBy: madeBy(),
    createdAt: madeAt(),
    editedAt: integer("edited_at", { mode: "timestamp" }),
    ...hidden(),
  },
  (t) => [index("shop_world_pieces_area").on(t.areaId)],
);

/** What a card was built on. Cards can come from another shop. */
export const shopWorldLinks = sqliteTable(
  "shop_world_links",
  {
    pieceId: integer("piece_id").notNull().references(() => shopWorldPieces.id),
    fromId: integer("from_id").notNull().references(() => shopWorldPieces.id),
  },
  (t) => [primaryKey({ columns: [t.pieceId, t.fromId] }), index("shop_world_links_from").on(t.fromId)],
);

/** One vote per person per card: 0 build it, 1 not sure, 2 problem. */
export const shopWorldStances = sqliteTable(
  "shop_world_stances",
  {
    pieceId: integer("piece_id").notNull().references(() => shopWorldPieces.id),
    personId: integer("person_id").notNull().references(() => shopWorldPeople.id),
    stance: integer("stance").notNull(),
    createdAt: madeAt(),
  },
  (t) => [primaryKey({ columns: [t.pieceId, t.personId] })],
);

export const shopWorldReplies = sqliteTable(
  "shop_world_replies",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    pieceId: integer("piece_id").notNull().references(() => shopWorldPieces.id),
    kind: text("kind", { enum: ["add", "worry", "ask"] }).notNull(),
    body: text("body").notNull(),
    /** The card this reply was turned into. */
    cardId: integer("card_id").references(() => shopWorldPieces.id),
    createdBy: madeBy(),
    createdAt: madeAt(),
    ...hidden(),
  },
  (t) => [index("shop_world_replies_piece").on(t.pieceId)],
);

export const shopWorldReplyVotes = sqliteTable(
  "shop_world_reply_votes",
  {
    replyId: integer("reply_id").notNull().references(() => shopWorldReplies.id),
    personId: integer("person_id").notNull().references(() => shopWorldPeople.id),
    createdAt: madeAt(),
  },
  (t) => [primaryKey({ columns: [t.replyId, t.personId] })],
);

/** Drawings and photos. The files are in the folder _server/pictures.ts names. */
export const shopWorldPictures = sqliteTable("shop_world_pictures", {
  file: text("file").primaryKey(),
  type: text("type").notNull(),
  bytes: integer("bytes").notNull(),
  createdBy: madeBy(),
  createdAt: madeAt(),
});

/** A robot someone snapped together on the bench. */
export const shopWorldBuilds = sqliteTable(
  "shop_world_builds",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    shopId: integer("shop_id").notNull().references(() => shopWorldShops.id),
    name: text("name").notNull(),
    /** BuildPart[] as JSON. */
    parts: text("parts", { mode: "json" }).$type<unknown>().notNull(),
    createdBy: madeBy(),
    createdAt: madeAt(),
    ...hidden(),
  },
  (t) => [index("shop_world_builds_shop").on(t.shopId)],
);

export const shopWorldBuildVotes = sqliteTable(
  "shop_world_build_votes",
  {
    buildId: integer("build_id").notNull().references(() => shopWorldBuilds.id),
    personId: integer("person_id").notNull().references(() => shopWorldPeople.id),
    createdAt: madeAt(),
  },
  (t) => [primaryKey({ columns: [t.buildId, t.personId] })],
);

/** Someone asking a lead to look at something. */
export const shopWorldFlags = sqliteTable("shop_world_flags", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  targetKind: text("target_kind", { enum: ["piece", "reply", "build"] }).notNull(),
  targetId: integer("target_id").notNull(),
  why: text("why").notNull().default(""),
  createdBy: madeBy(),
  createdAt: madeAt(),
  doneAt: integer("done_at", { mode: "timestamp" }),
  doneBy: integer("done_by").references(() => shopWorldPeople.id),
});

/** Who did what, in order. Only ever added to. The name and role are as they were at that moment. */
export const shopWorldLog = sqliteTable(
  "shop_world_log",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    at: integer("at", { mode: "timestamp" }).notNull().default(now),
    personId: integer("person_id").notNull().references(() => shopWorldPeople.id),
    name: text("name").notNull(),
    role: text("role").notNull(),
    action: text("action").notNull(),
    targetKind: text("target_kind").notNull(),
    targetId: text("target_id").notNull(),
    shopId: integer("shop_id"),
    /** What it was and what it became, as JSON. */
    detail: text("detail", { mode: "json" }).$type<unknown>(),
  },
  (t) => [index("shop_world_log_person").on(t.personId), index("shop_world_log_target").on(t.targetKind, t.targetId)],
);
