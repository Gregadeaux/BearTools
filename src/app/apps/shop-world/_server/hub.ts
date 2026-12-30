import "server-only";
import type { LiveBear, LiveEvent, Move, PersonId } from "../_lib/types";

// Who is here right now and what to tell them. In memory only: a restart forgets it, and the browsers come back by themselves.
// It works because the site runs on one machine.

export type Listener = {
  person: PersonId;
  isLead: boolean;
  shopId: number;
  send(text: string): void;
  /** `wait`: how many milliseconds the browser should wait before it comes back. */
  close(wait?: number): void;
};

type Hub = { listeners: Set<Listener>; bears: Map<PersonId, LiveBear> };
/** On globalThis because each address may load its own copy of this file. */
const shared = globalThis as { shopWorldHub?: Hub };
const hub = (shared.shopWorldHub ??= { listeners: new Set(), bears: new Map() });

const MOST_LISTENERS = 400;
const MOST_PER_PERSON = 6;
/** A reload closes the old tab a moment before the new one opens. */
const GONE_AFTER_MS = 4000;

const asText = (event: LiveEvent) => `data: ${JSON.stringify(event)}\n\n`;

/** Leads may get another version than everyone else, because only they see hidden things. Null sends nothing. */
export function tell(shopId: number, forLeads: LiveEvent | null, forOthers: LiveEvent | null = forLeads): void {
  const leads = forLeads && asText(forLeads);
  const others = forOthers === forLeads ? leads : forOthers && asText(forOthers);
  for (const listener of hub.listeners) {
    if (listener.shopId !== shopId) continue;
    const text = listener.isLead ? leads : others;
    if (text) listener.send(text);
  }
}

export function tellEveryone(event: LiveEvent): void {
  const text = asText(event);
  for (const listener of hub.listeners) listener.send(text);
}

/** Only this person, in every tab that has this shop open. */
export function tellPerson(person: PersonId, shopId: number, event: LiveEvent): void {
  const text = asText(event);
  for (const listener of hub.listeners)
    if (listener.person === person && listener.shopId === shopId) listener.send(text);
}

/** Only leads, whichever shop they are in. */
export function tellLeads(event: LiveEvent): void {
  const text = asText(event);
  for (const listener of hub.listeners) if (listener.isLead) listener.send(text);
}

const tellOthersAbout = (person: PersonId, shopId: number, event: LiveEvent) => {
  const text = asText(event);
  for (const listener of hub.listeners)
    if (listener.shopId === shopId && listener.person !== person) listener.send(text);
};

/** False when the shop is full. */
export function join(listener: Listener): boolean {
  if (hub.listeners.size >= MOST_LISTENERS) return false;
  const mine = [...hub.listeners].filter(({ person }) => person === listener.person);
  // The newest tab wins. The oldest one may come back in a minute.
  if (mine.length >= MOST_PER_PERSON) mine[0].close(60_000);
  hub.listeners.add(listener);
  return true;
}

export function leave(listener: Listener): void {
  if (hub.listeners.delete(listener)) goneSoon(listener.person, listener.shopId);
}

export const isListening = (person: PersonId, shopId: number) =>
  [...hub.listeners].some((one) => one.person === person && one.shopId === shopId);

function goneSoon(person: PersonId, shopId: number): void {
  setTimeout(() => {
    if (hub.bears.get(person)?.shopId !== shopId || isListening(person, shopId)) return;
    hub.bears.delete(person);
    tellOthersAbout(person, shopId, { type: "gone", person });
  }, GONE_AFTER_MS).unref();
}

export const bearsIn = (shopId: number, except: PersonId): LiveBear[] =>
  [...hub.bears.values()].filter((bear) => bear.shopId === shopId && bear.person !== except);

/** One bear per person, wherever they moved last. */
export function moveBear(person: PersonId, move: Move): void {
  const before = hub.bears.get(person);
  if (before && before.shopId !== move.shopId)
    tellOthersAbout(person, before.shopId, { type: "gone", person });
  const bear = { ...move, person };
  hub.bears.set(person, bear);
  tellOthersAbout(person, move.shopId, { type: "bear", bear });
  // A move can arrive just before the tab starts listening, or after it stopped.
  if (!isListening(person, move.shopId)) goneSoon(person, move.shopId);
}

/** Bears that were looking at an idea step back into the room when it gets hidden. */
export function leaveIdea(shopId: number, pieceId: number, areaId: number): void {
  for (const bear of hub.bears.values())
    if (bear.shopId === shopId && bear.place === `idea:${pieceId}`)
      moveBear(bear.person, { ...bear, place: `area:${areaId}` });
}

/** Makes every open page load its shop again, for a change too big to tell piece by piece. Spread over a second. */
export function reloadEveryone(): void {
  for (const listener of [...hub.listeners]) listener.close(200 + Math.round(Math.random() * 1000));
}
