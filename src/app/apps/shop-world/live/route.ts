import { getDb } from "@/lib/db/client";
import type { LiveEvent, Move, Place } from "../_lib/types";
import { countOpenFlags } from "../_server/about-me";
import { isFromHere, isId, readId } from "../_server/check";
import { loadPeople, loadShops } from "../_server/data";
import { bearsIn, join, leave, moveBear, type Listener } from "../_server/hub";
import { takeTurn } from "../_server/limits";
import { findMe, findMeFast } from "../_server/me";
import { readBody } from "../_server/pictures";
import { isPlace } from "../_server/publish";
import { inTurn } from "../_server/store";

const HEARTBEAT_MS = 20_000;
/** Then the browser connects again, which checks the sign-in and the role again. */
const STREAM_MS = 5 * 60_000;
/** A browser that can't keep up gets cut off instead of filling the server's memory. It reloads when it is back. */
const MOST_WAITING = 500;

/** Everything that happens in one shop, as Server-Sent Events. */
export async function GET(request: Request) {
  const me = await findMe();
  if (!me) return new Response("Your account could not be checked.\n", { status: 401 });
  const shopId = readId(new URL(request.url).searchParams.get("shop"));
  const db = await getDb();
  if (!shopId || !(await loadShops(db)).some(({ id }) => id === shopId))
    return new Response("There is no such shop.\n", { status: 404 });
  const bears = bearsIn(shopId, me.id);
  const hello: LiveEvent = {
    type: "hello",
    bears,
    people: bears.length > 0 ? await loadPeople(db, bears.map(({ person }) => person)) : [],
  };

  const encoder = new TextEncoder();
  let stop = () => {};
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      let isOpen = true;
      const send = (text: string) => {
        if (!isOpen) return;
        controller.enqueue(encoder.encode(text));
        if ((controller.desiredSize ?? 0) < -MOST_WAITING) listener.close();
      };
      const listener: Listener = {
        person: me.id,
        isLead: me.isLead,
        shopId,
        send,
        close(wait) {
          if (!isOpen) return;
          if (wait) send(`retry: ${wait}\n\n`);
          stop();
          controller.close();
        },
      };
      const heartbeat = setInterval(() => send(": still here\n\n"), HEARTBEAT_MS);
      // A little spread, so that everyone who came in together doesn't come back together.
      const end = setTimeout(() => listener.close(), STREAM_MS + Math.random() * 60_000);
      stop = () => {
        isOpen = false;
        clearInterval(heartbeat);
        clearTimeout(end);
        leave(listener);
      };
      send(`retry: 2000\n\ndata: ${JSON.stringify(hello)}\n\n`);
      if (!join(listener)) return listener.close(30_000);
      // A tab that slept may have missed these. In turn, so that a change can't slip in between reading and sending.
      const catchUp = inTurn(async (now) => {
        const news: LiveEvent[] = [{ type: "shops", shops: await loadShops(now) }];
        if (me.isLead) news.push({ type: "flags", open: await countOpenFlags(now) });
        for (const event of news) send(`data: ${JSON.stringify(event)}\n\n`);
      });
      catchUp.catch((error: unknown) => console.error("shop-world: a page could not catch up", error));
      request.signal.addEventListener("abort", () => listener.close());
      if (request.signal.aborted) listener.close();
    },
    cancel: () => stop(),
  });
  return new Response(body, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      // no-transform keeps the site from compressing it, which would hold events back.
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}

/** The floor of the biggest shop is much smaller than this. */
const FAR_AWAY = 200;
const ROOMS: readonly string[] = ["hub", "dressing", "bench"];

function readMove(value: unknown): Move | null {
  if (typeof value !== "object" || value === null) return null;
  const { shopId, place, x, z, toX, toZ } = value as Record<string, unknown>;
  if (!isId(shopId) || typeof place !== "string") return null;
  const steps = [x, z, toX, toZ].map((step) =>
    typeof step === "number" && Number.isFinite(step)
      ? Math.round(Math.min(FAR_AWAY, Math.max(-FAR_AWAY, step)) * 100) / 100
      : null,
  );
  if (steps.includes(null)) return null;
  const [fromX, fromZ, nextX, nextZ] = steps as number[];
  return { shopId, place: place as Place, x: fromX, z: fromZ, toX: nextX, toZ: nextZ };
}

/** "My bear is here and walks there." Not logged and not stored. */
export async function POST(request: Request) {
  if (!(await isFromHere(request))) return new Response("Move from the Shop World page.\n", { status: 403 });
  const me = await findMeFast();
  if (!me) return new Response("Your account could not be checked.\n", { status: 401 });
  if (!takeTurn("move", me.id)) return new Response("Slow down a little.\n", { status: 429 });
  const body = await readBody(request, 1000);
  let move: Move | null = null;
  try {
    move = readMove(JSON.parse(body?.toString("utf8") ?? ""));
  } catch {
    // Not JSON, so it isn't a move.
  }
  if (!move) return new Response("That is not a move.\n", { status: 400 });

  const db = await getDb();
  const [, kind, id] = /^(area|idea):(\d{1,15})$/.exec(move.place) ?? [];
  const isReal = kind
    ? await isPlace(db, move.shopId, kind as "area" | "idea", Number(id))
    : ROOMS.includes(move.place) && (await loadShops(db)).some((shop) => shop.id === move.shopId);
  if (!isReal) return new Response("There is no such place.\n", { status: 400 });
  moveBear(me.id, move);
  return new Response(null, { status: 204 });
}
