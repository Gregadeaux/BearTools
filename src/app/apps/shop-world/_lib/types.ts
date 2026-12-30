// What the server sends to the page, and the few rules both sides share.
// People, shops, subsystems, cards, replies and builds are plain numbers here. BearParts account ids never leave the server.
import type { Look } from "./look";

export type PersonId = number;
export type Person = { id: PersonId; name: string; look: Look };
export type Me = Person & { isLead: boolean };

export type Shop = { id: number; name: string; season: number | null; wall: number };
export type Area = { id: number; shopId: number; name: string; tint: number };

export const KINDS = {
  note: "Note", sketch: "Drawing", picture: "Picture", link: "Link", video: "Video",
  onshape: "Onshape", claude: "Claude artifact", chatgpt: "ChatGPT artifact",
} as const;
export type Kind = keyof typeof KINDS;

export const STANCES = ["Build it", "Not sure", "Problem"] as const;
export type Stance = 0 | 1 | 2;

export const REPLY_KINDS = {
  add: { one: "Add-on", many: "Add-ons", prompt: "What would make it better?" },
  worry: { one: "Worry", many: "Worries", prompt: "What could go wrong?" },
  ask: { one: "Question", many: "Questions", prompt: "What do we need to know?" },
} as const;
export type ReplyKind = keyof typeof REPLY_KINDS;

export type Reply = {
  id: number; kind: ReplyKind; body: string; by: PersonId; at: number;
  votes: PersonId[];
  /** The card it was turned into. */
  cardId: number | null;
  /** Only leads get hidden replies, with this set. */
  hidden?: true;
};

export type Piece = {
  id: number; areaId: number; kind: Kind; title: string; body: string;
  url: string | null;
  /** Address of the picture on this site. */
  picture: string | null;
  block: string | null; color: number;
  by: PersonId;
  /** Milliseconds, as in Date.now(). */
  at: number; editedAt: number | null;
  /** The cards it was built on. */
  from: number[];
  /** Who voted what: [build it, not sure, problem]. */
  votes: [PersonId[], PersonId[], PersonId[]];
  replies: Reply[];
  /** Only leads get hidden cards, with this set. */
  hidden?: true;
};

/** A card in another shop that a card here is linked to. */
export type FarPiece = { id: number; title: string; areaId: number; areaName: string; shopId: number; shopName: string; from: number[] };

export type BuildPart = {
  /** A block's id. */ block: string;
  /** Its slider, 0 to 1. */ knob: number;
};
export type Build = { id: number; name: string; parts: BuildPart[]; by: PersonId; at: number; votes: PersonId[]; hidden?: true };

/** Everything about one shop. The page loads this once, then keeps it fresh with LiveEvents. */
export type ShopData = {
  shop: Shop; areas: Area[]; pieces: Piece[]; far: FarPiece[]; builds: Build[]; people: Person[];
  /** Only about the person asking. */
  notices: Notice[];
  /** What the person asking has flagged and no lead has looked at yet. */
  flagged: Target[];
};

export type Target = { kind: "piece" | "reply" | "build"; id: number };

/** "A lead hid this", for the person who made it. `text` is the title or the reply. Sent for two weeks. */
export type Notice = Target & { text: string; why: string; at: number };

/** Where a bear is. */
export type Place = "hub" | "dressing" | "bench" | `area:${number}` | `idea:${number}`;

/** "I'm at x, z, walking to toX, toZ." The others work out the steps in between, so a walk costs one message. */
export type Move = { shopId: number; place: Place; x: number; z: number; toX: number; toZ: number };
export type LiveBear = Move & { person: PersonId };

/** What the server sends down the /live stream of one shop. Each says the whole new state of one thing. */
export type LiveEvent =
  | { type: "hello"; bears: LiveBear[]; people: Person[] }
  | { type: "bear"; bear: LiveBear }
  | { type: "gone"; person: PersonId }
  | { type: "person"; person: Person }
  | { type: "piece"; piece: Piece; people: Person[]; far: FarPiece[] }
  /** Hidden, for everyone who isn't a lead. */
  | { type: "piece-gone"; id: number }
  | { type: "build"; build: Build; people: Person[] }
  | { type: "build-gone"; id: number }
  | { type: "area"; area: Area }
  | { type: "area-gone"; id: number }
  | { type: "shops"; shops: Shop[] }
  /** These two go only to the person they are about. Each is their whole list in this shop. */
  | { type: "notices"; notices: Notice[] }
  | { type: "flagged"; flagged: Target[] }
  /** Only to leads: how many flags are open, in all shops. */
  | { type: "flags"; open: number };

/** What every server action answers. The error is a sentence for the person. */
export type Result<T = null> = { ok: true; value: T } | { ok: false; error: string };

export const LIMITS = {
  shopName: 40, areaName: 24, areasPerShop: 12, title: 80, body: 1000, url: 2000, reply: 140,
  buildName: 40, buildParts: 6, why: 200, pictureBytes: 3_000_000,
} as const;

export const WALK_SPEED = 9;

/** Wall colors for shops, and [light, deep] pairs for subsystems. The 3D scenes need real values, so these can't be theme tokens. */
export const SHOP_WALLS = ["#2b4468", "#1f6b5c", "#6a4a86", "#8a4b2f"] as const;
export const AREA_TINTS = [
  ["#cee5ff", "#2459aa"], ["#c7e9d9", "#0b6b52"], ["#ffd4c4", "#a63f18"],
  ["#ddd5ff", "#5b3fb0"], ["#ffe7ad", "#8a5a00"], ["#fbdce6", "#a03560"],
] as const;
export const NOTE_COLORS = ["#ffe9a8", "#cee5ff", "#ffc9b5", "#c7e9d9"] as const;

export const areaTint = (area: Area) => AREA_TINTS[area.tint % AREA_TINTS.length];
export const crowd = (piece: Piece) => piece.votes[0].length + piece.votes[1].length + piece.votes[2].length;

/** What kind of link an address is, or null when it isn't a web address. */
export function readLink(raw: string): { kind: Kind; url: string; site: string } | null {
  const text = raw.trim();
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`;
  if (!URL.canParse(full)) return null;
  const url = new URL(full);
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password || !url.hostname.includes(".")) return null;
  const site = url.hostname.replace(/^www\./, "");
  const at = (...names: string[]) => names.some((name) => site === name || site.endsWith(`.${name}`));
  const kind: Kind = at("youtube.com", "youtu.be", "vimeo.com") ? "video"
    : at("onshape.com") ? "onshape"
    : at("claude.ai", "claude.site", "claudeusercontent.com") ? "claude"
    : at("chatgpt.com", "openai.com") ? "chatgpt" : "link";
  return { kind, url: url.href, site };
}
