import type { Family } from "./ideas";
import { crowd, KINDS, type Kind, type PersonId, type Piece } from "./types";

/** Anything that knows what people are called. */
type Named = ReadonlyMap<PersonId, { name: string }>;

export const many = (count: number, one: string, more = `${one}s`) =>
  `${count} ${count === 1 ? one : more}`;

export const peopleCount = (piece: Piece) => many(crowd(piece), "person", "people");

export const kindWord = (kind: Kind) =>
  kind === "onshape" || kind === "claude" || kind === "chatgpt"
    ? KINDS[kind]
    : KINDS[kind].toLowerCase();

const day = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const dayAndYear = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" });
const moment = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

export function dateWord(at: number): string {
  const date = new Date(at);
  return (date.getFullYear() === new Date().getFullYear() ? day : dayAndYear).format(date);
}

export const momentWord = (at: number) => moment.format(at);

export const nameOf = (people: Named, id: PersonId) =>
  people.get(id)?.name ?? "Someone";

/** The first name, and the start of the last one when the shop has two people by that first name. */
export function shortName(people: Named, id: PersonId): string {
  const name = nameOf(people, id);
  const [first, ...rest] = name.split(" ");
  const last = rest.at(-1);
  if (!last) return first;
  for (const [otherId, other] of people)
    if (otherId !== id && other.name.split(" ")[0] === first && other.name !== name)
      return `${first} ${last[0]}.`;
  return first;
}

/** "You, Theo +3" */
export function whoWord(people: Named, ids: PersonId[], me: PersonId, most = 2): string {
  const sorted = ids.includes(me) ? [me, ...ids.filter((id) => id !== me)] : ids;
  const names = sorted.slice(0, most).map((id) => (id === me ? "You" : shortName(people, id)));
  const rest = sorted.length - names.length;
  return names.join(", ") + (rest > 0 ? ` +${rest}` : "");
}

/** A card that shows something in 3D, whatever kind of link or drawing it started as. */
export const isModel = ({ block, kind }: Piece) => block !== null || kind === "onshape";

/** What is in an idea, in a few words. Every card counts once. */
export function holds(pile: Piece[]): string {
  const rest = pile.filter((piece) => !isModel(piece));
  const count = (...kinds: Kind[]) => rest.filter(({ kind }) => kinds.includes(kind)).length;
  const replies = pile.reduce((sum, { replies }) => sum + replies.length, 0);
  return [
    { count: count("sketch", "picture"), words: ["drawing"] },
    { count: pile.length - rest.length, words: ["model"] },
    { count: count("link", "video", "claude", "chatgpt"), words: ["link"] },
    { count: count("note"), words: ["note"] },
    { count: replies, words: ["reply", "replies"] },
  ]
    .filter(({ count }) => count > 0)
    .map(({ count, words: [one, more] }) => many(count, one, more))
    .join(", ");
}

export const questions = (pile: Piece[]) =>
  pile.reduce((sum, { replies }) => sum + replies.filter(({ kind }) => kind === "ask").length, 0);

/** How far an idea got: 0 idea, 1 model, 2 block. */
export function stepOf(piece: Piece, family: Family): 0 | 1 | 2 {
  if (piece.block) return 2;
  return piece.kind === "onshape" || family.kids(piece.id).some(({ block }) => block) ? 1 : 0;
}

/** What to say when a text is longer than it can be. */
export function overWord(text: string, most: number): string {
  const over = text.trim().length - most;
  return over > 0 ? `That’s ${many(over, "character")} too long. ${most} is the most.` : "";
}

/** How much room there is, once it gets tight. */
export function leftWord(text: string, most: number): string {
  const left = most - text.trim().length;
  return left >= 0 && left <= Math.max(8, most / 5) ? `${many(left, "character")} left` : "";
}
