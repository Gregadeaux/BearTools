import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import type { Look } from "../_lib/look";
import type { LiveEvent, Me, Move, Shop, ShopData } from "../_lib/types";
import { makeBears } from "./bears";
import { changeShop, namesOf, type ShopChange, type ShopState } from "./shop-state";

const LIVE = "/apps/shop-world/live";
/** A hidden tab stops listening after this long, and catches up when it is looked at again. */
const SLEEP_MS = 60_000;
const RETRY_MS = 5_000;
/** After a break, everyone's page catches up at another moment within this time, and not all at once. */
const SPREAD_MS = 3_000;

/** What the server sends with the page. */
export type Start = { me: Me; shops: Shop[]; data: ShopData | null };
export type Trouble = "missing" | "offline";

/** A change to what is stored about the shop, unlike a look, which is about you. */
type Change = Exclude<ShopChange, { type: "loaded" | "look" | "flags" }>;

async function loadShop(shopId: number): Promise<ShopData | Trouble> {
  try {
    const answer = await fetch(`/apps/shop-world/data/${shopId}`, { cache: "no-store" });
    if (!answer.ok) return answer.status === 404 ? "missing" : "offline";
    return (await answer.json()) as ShopData;
  } catch {
    return "offline";
  }
}

/**
 * Everything about one shop, kept fresh: loaded once per connection, then changed event by event as others do things.
 * `asksFor`: the shop in the address. The last one stays until the new one is there.
 * `onTrouble`: the new one didn't come. `loaded` is the shop that is still there, if any.
 */
export function useShop(
  start: Start,
  asksFor: number | undefined,
  onTrouble: (why: Trouble, loaded: number | undefined) => void,
) {
  const [state, setState] = useState<ShopState>(() => ({
    ...start, names: namesOf(start.data?.people ?? []), openFlags: 0,
  }));
  const [bears] = useState(makeBears);
  /** The same as `state`, but never a render behind, for what happens right after a change. */
  const newest = useRef(state);
  /** What came in for a shop while its data is on its way. That data can be older, so this goes on top of it. */
  const waiting = useRef<{ shopId: number; changes: Change[] } | null>(null);
  /** Counts the news about each card, so a slow answer isn't mistaken for the newest. */
  const cardNews = useRef(new Map<number, number>());
  const lastMove = useRef<Move | null>(null);

  const change = useCallback((next: ShopChange) => {
    const before = newest.current;
    newest.current = changeShop(before, next);
    if (newest.current !== before) setState(newest.current);
  }, []);
  const latest = useCallback(() => newest.current.data, []);

  /** `shopId`: the shop this is about, because an answer can come back after you went to another one. */
  const apply = useCallback((next: Change, shopId: number) => {
    if (waiting.current?.shopId === shopId) waiting.current.changes.push(next);
    if (newest.current.data?.shop.id === shopId) change(next);
  }, [change]);

  const applyLook = useCallback((look: Look) => change({ type: "look", look }), [change]);
  const applyShops = useCallback((edit: (shops: Shop[]) => Shop[]) => {
    change({ type: "shops", shops: edit(newest.current.shops) });
  }, [change]);

  const applyFlags = useCallback((open: number) => change({ type: "flags", open }), [change]);

  const heardOf = useCallback((pieceId: number) => cardNews.current.get(pieceId) ?? 0, []);

  const move = useCallback((next: Move) => {
    lastMove.current = next;
    void postMove(next);
  }, []);

  const loadedShop = state.data?.shop.id;
  // An address without a shop means the one the page opened with, unless that was archived meanwhile.
  const wanted = asksFor ?? (state.data ? start.data?.shop.id : undefined);
  const trouble = useEffectEvent(onTrouble);
  useEffect(() => {
    if (wanted === undefined) return;
    let source: EventSource | null = null;
    let reopening: ReturnType<typeof setTimeout> | undefined;
    let loading: ReturnType<typeof setTimeout> | undefined;
    let round = 0;
    let isGone = false;
    const isLoaded = () => newest.current.data?.shop.id === wanted;
    // The first connection closes the gap after the page was made. The later ones follow a break.
    let isFirst = true;
    if (!isLoaded()) bears.clear();

    const load = async () => {
      const mine = ++round;
      const changes: Change[] = [];
      waiting.current = { shopId: wanted, changes };
      const answer = await loadShop(wanted);
      if (isGone || mine !== round) return;
      waiting.current = null;
      if (typeof answer !== "string") {
        change({ type: "loaded", data: answer });
        for (const one of changes) change(one);
        return;
      }
      if (answer === "missing") {
        isGone = true;
        close();
        applyShops((shops) => shops.filter(({ id }) => id !== wanted));
      }
      if (!isLoaded()) trouble(answer, newest.current.data?.shop.id);
      else if (source) loadSoon(RETRY_MS);
    };
    const loadSoon = (wait: number) => {
      clearTimeout(loading);
      loading = setTimeout(() => void load(), wait + Math.random() * SPREAD_MS);
    };

    const hear = (event: LiveEvent) => {
      if (event.type === "bear" || event.type === "gone") {
        bears.tell(event);
        return;
      }
      if (event.type === "flags") {
        applyFlags(event.open);
        return;
      }
      if (event.type === "hello") bears.tell(event);
      if (event.type === "piece") {
        const { id } = event.piece;
        cardNews.current.set(id, (cardNews.current.get(id) ?? 0) + 1);
      }
      apply(event, wanted);
    };
    const close = () => {
      source?.close();
      source = null;
    };
    const open = () => {
      if (isGone || source) return;
      const mine = new EventSource(`${LIVE}?shop=${wanted}`);
      source = mine;
      mine.onopen = () => {
        if (isFirst || !isLoaded()) void load();
        else loadSoon(0);
        isFirst = false;
        if (lastMove.current?.shopId === wanted) void postMove(lastMove.current);
      };
      mine.onmessage = ({ data }: MessageEvent<string>) => {
        if (source === mine) hear(JSON.parse(data) as LiveEvent);
      };
      mine.onerror = () => {
        if (source !== mine) return;
        // It comes back by itself, unless the server refused it.
        const isRefused = mine.readyState === EventSource.CLOSED;
        if (isRefused) close();
        // Loading the shop says why: it can be gone. And without a stream it can still be looked at.
        if (isRefused || !isLoaded()) void load();
        if (!isRefused) return;
        clearTimeout(reopening);
        reopening = setTimeout(open, RETRY_MS + Math.random() * SPREAD_MS);
      };
    };
    const look = () => {
      clearTimeout(reopening);
      if (document.hidden) reopening = setTimeout(close, SLEEP_MS);
      else open();
    };

    open();
    document.addEventListener("visibilitychange", look);
    return () => {
      isGone = true;
      clearTimeout(reopening);
      clearTimeout(loading);
      document.removeEventListener("visibilitychange", look);
      if (waiting.current?.shopId === wanted) waiting.current = null;
      close();
    };
  }, [wanted, bears, apply, applyShops, applyFlags, change]);

  const isHere = loadedShop !== undefined && loadedShop === wanted;
  return { state, isHere, bears, latest, apply, applyLook, applyShops, applyFlags, move, heardOf };
}

/** Losing one step of a walk doesn't matter, so nothing waits for this. */
async function postMove(move: Move) {
  if (!navigator.onLine) return;
  try {
    await fetch(LIVE, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(move),
      keepalive: true,
    });
  } catch {}
}
