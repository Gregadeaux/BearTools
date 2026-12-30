import type { Look } from "../_lib/look";
import type {
  FarPiece, LiveEvent, Me, Person, PersonId, Piece, Shop, ShopData,
} from "../_lib/types";

export type ShopState = {
  me: Me;
  shops: Shop[];
  /** Null until there is a shop. */
  data: ShopData | null;
  /** Everyone in `data.people`. Stays the same map until a name changes, however often people dress up. */
  names: ReadonlyMap<PersonId, { name: string }>;
  /** For leads: how many flags are open, in all shops. */
  openFlags: number;
};

export type ShopChange =
  | Exclude<LiveEvent, { type: "bear" | "gone" }>
  | { type: "loaded"; data: ShopData }
  | { type: "look"; look: Look }
  /** A card without the news about people and other shops, as a server action answers it. */
  | { type: "card"; piece: Piece };

const isSame = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** Puts one thing in a list, in the place of its older self or at the end. The same list when nothing is new. */
function put<T extends { id: number }>(list: T[], one: T, merge: (old: T, next: T) => T = keep): T[] {
  const at = list.findIndex(({ id }) => id === one.id);
  if (at < 0) return [...list, one];
  const next = merge(list[at], one);
  return next === list[at] ? list : list.map((old, index) => (index === at ? next : old));
}

/** The old thing when the new one says the same, so that what shows it doesn't have to draw again. */
const keep = <T>(old: T, next: T): T => (isSame(old, next) ? old : next);

/** The same for every part of a card, because a vote on a card with many replies leaves all of those as they were. */
function keepPiece(old: Piece, next: Piece): Piece {
  if (old === next || isSame(old, next)) return old;
  const before = new Map(old.replies.map((reply) => [reply.id, reply]));
  const replies = next.replies.map((reply) => keep(before.get(reply.id) ?? reply, reply));
  const areSame = replies.length === old.replies.length && replies.every((reply, index) => reply === old.replies[index]);
  return {
    ...next,
    votes: keep(old.votes, next.votes),
    from: keep(old.from, next.from),
    replies: areSame ? old.replies : replies,
  };
}

const without = <T extends { id: number }>(list: T[], id: number) =>
  list.some((one) => one.id === id) ? list.filter((one) => one.id !== id) : list;

const putAll = <T extends { id: number }>(list: T[], news: T[]) => news.reduce((all, one) => put(all, one), list);

const withPiece = (data: ShopData, piece: Piece, far: FarPiece[], people: Person[]): ShopData => ({
  ...data,
  pieces: put(data.pieces, piece, keepPiece),
  far: putAll(data.far, far),
  people: putAll(data.people, people),
});

function changeData(data: ShopData, change: ShopChange): ShopData {
  switch (change.type) {
    case "hello":
      return { ...data, people: putAll(data.people, change.people) };
    case "person":
      return { ...data, people: put(data.people, change.person) };
    case "piece":
      return withPiece(data, change.piece, change.far, change.people);
    case "card":
      return withPiece(data, change.piece, [], []);
    case "piece-gone":
      return { ...data, pieces: without(data.pieces, change.id), far: without(data.far, change.id) };
    case "build":
      return {
        ...data,
        builds: put(data.builds, change.build),
        people: putAll(data.people, change.people),
      };
    case "build-gone":
      return { ...data, builds: without(data.builds, change.id) };
    case "area":
      return change.area.shopId === data.shop.id
        ? { ...data, areas: put(data.areas, change.area) }
        : data;
    case "area-gone":
      return {
        ...data,
        areas: without(data.areas, change.id),
        pieces: data.pieces.filter(({ areaId }) => areaId !== change.id),
      };
    case "notices":
      return { ...data, notices: keep(data.notices, change.notices) };
    case "flagged":
      return { ...data, flagged: keep(data.flagged, change.flagged) };
    case "shops":
      return { ...data, shop: change.shops.find(({ id }) => id === data.shop.id) ?? data.shop };
    default:
      return data;
  }
}

/** The data itself when every part of it stayed the same. */
const keepData = (old: ShopData, next: ShopData) =>
  (Object.keys(next) as (keyof ShopData)[]).every((key) => old[key] === next[key]) ? old : next;

export function namesOf(people: Person[], old?: ShopState["names"]): ShopState["names"] {
  if (old?.size === people.length && people.every(({ id, name }) => old.get(id)?.name === name)) return old;
  return new Map(people.map(({ id, name }) => [id, { name }]));
}

/** A shop that was just loaded, with everything that didn't change since the last time kept as it was. */
function withLoaded(old: ShopData | null, next: ShopData): ShopData {
  if (old?.shop.id !== next.shop.id) return next;
  const pieces = new Map(old.pieces.map((piece) => [piece.id, piece]));
  return {
    ...next,
    pieces: next.pieces.map((piece) => keepPiece(pieces.get(piece.id) ?? piece, piece)),
    people: keep(old.people, next.people),
    notices: keep(old.notices, next.notices),
    flagged: keep(old.flagged, next.flagged),
  };
}

export function changeShop(state: ShopState, change: ShopChange): ShopState {
  if (change.type === "look") return { ...state, me: { ...state.me, look: change.look } };
  if (change.type === "flags") return { ...state, openFlags: change.open };
  if (change.type === "loaded") {
    const data = withLoaded(state.data, change.data);
    return { ...state, data, shops: put(state.shops, data.shop), names: namesOf(data.people, state.names) };
  }
  const data = state.data && keepData(state.data, changeData(state.data, change));
  const shops = change.type === "shops" ? change.shops : state.shops;
  // Without any shop there is nothing left to show.
  if (shops.length === 0) return { ...state, shops, data: null };
  if (data === state.data && shops === state.shops) return state;
  return { ...state, shops, data, names: data ? namesOf(data.people, state.names) : state.names };
}
