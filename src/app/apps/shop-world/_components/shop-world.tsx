"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { Button } from "@ui-sdk/react/button";
import {
  useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type CSSProperties,
} from "react";
import { FILTERS } from "../_lib/filters";
import { family } from "../_lib/ideas";
import { COLORS } from "../_lib/look";
import { areaTint, type Area, type Place } from "../_lib/types";
import type { FilterId, Go } from "../_three/view";
import { Crumbs } from "./crumbs";
import { Dialogs } from "./dialogs";
import { FloorDock, IdeaDock, RoomDock } from "./dock";
import { DressingRoom } from "./dressing-room";
import { FirstRun } from "./first-run";
import { IdeaPage } from "./idea-page";
import { Messages, useMessages } from "./messages";
import { Notices } from "./notices";
import { PlainView } from "./plain-view";
import { ShopContext, ToolsContext, type Asked, type Tools } from "./shop-context";
import { HUB, readSpot, type Spot } from "./spot";
import { useActions } from "./use-actions";
import { useLook } from "./use-look";
import { useShop, type Start } from "./use-shop";
import { toStart, useTravel } from "./use-travel";
import { WorldView } from "./world-view";
import "./shop-world.css";

const Bench = dynamic(() => import("./bench"), { ssr: false });

const colorOf = (id: (typeof COLORS)[number][0]) => COLORS.find(([one]) => one === id)?.[2];
/** The colors of the three votes. The site has no tokens for them. */
const VOTES = {
  "--sw-yes": colorOf("team"),
  "--sw-unsure": "color-mix(in srgb, var(--toolbox-gold) 82%, var(--toolbox-ink))",
  "--sw-no": colorOf("orange"),
} as CSSProperties;

/** What was pressed to open a dialog. A menu is gone by the time the dialog closes, so then it's the button of the menu. */
function findOpener(): HTMLElement | null {
  const pressed = document.activeElement;
  const menu = pressed?.closest("[data-slot='menu-content']");
  const box = menu ? document.getElementById(menu.getAttribute("aria-labelledby") ?? "") : pressed;
  return box instanceof HTMLElement && box !== document.body ? box : null;
}

const goBack = () => window.history.back();
/** Anything that closes itself with Escape. */
const OPEN_LAYER = ["dialog", "popover", "menu", "select"].map((name) => `[data-slot="${name}-content"]`).join();
const TYPING = "input, textarea, select, [contenteditable]";

export default function ShopWorld({ start, openFlags: counted }: { start: Start; openFlags: { open: number } }) {
  const { toaster, say, fail } = useMessages();
  const router = useRouter();
  const { spot, leave, swap, fading, canGoBack, shopId: asksFor } = useTravel();

  /* The address can ask for another shop than the one that is loaded, after a click or the back button. */
  const { state, isHere, bears, latest, apply, applyLook, applyShops, applyFlags, move, heardOf } = useShop(
    start,
    asksFor,
    (why, loaded) => {
      say(
        why === "missing"
          ? "That shop isn’t here any more."
          : "That shop didn’t load. Check your connection and try again.",
      );
      if (loaded === undefined) toStart();
      else swap({ spot: HUB, shopId: loaded });
    },
  );
  const { me, shops, data, names, openFlags } = state;
  const actions = useActions({ me: me.id, isLead: me.isLead, latest, apply, applyShops, heardOf, say, fail });
  const dress = useLook(applyLook, say);
  const [asked, setAsked] = useState<Asked | null>(null);
  const [chosen, setChosen] = useState<{ area: number; filter: FilterId } | null>(null);
  const [noWorld, setNoWorld] = useState(false);
  const [openedAt] = useState(() => Date.now());

  const pieces = data?.pieces;
  const kin = useMemo(() => family(pieces ?? []), [pieces]);
  /** Leads still find hidden cards by their link, but they no longer hang in the rooms. */
  const shown = useMemo(
    () =>
      data?.pieces.some(({ hidden }) => hidden)
        ? { ...data, pieces: data.pieces.filter(({ hidden }) => !hidden) }
        : data,
    [data],
  );
  const shownKin = useMemo(() => (shown?.pieces === pieces ? kin : family(shown?.pieces ?? [])), [shown, pieces, kin]);

  const wanted = spot.kind === "idea" ? kin.get(spot.id) : undefined;
  /** Someone can take the card away that is open beside the map. Then its idea is still there to look at. */
  const [lastOpen, setLastOpen] = useState<{ card: number; root: number } | null>(null);
  const card = wanted ?? (spot.kind === "idea" && lastOpen?.card === spot.id ? kin.get(lastOpen.root) : undefined);
  const root = card && kin.root(card);
  if (wanted && root && (lastOpen?.card !== wanted.id || lastOpen.root !== root.id))
    setLastOpen({ card: wanted.id, root: root.id });
  const isCardGone = root !== undefined && !wanted;
  const areaId = root?.areaId ?? (spot.kind === "area" ? spot.id : undefined);
  const area = data?.areas.find(({ id }) => id === areaId) ?? null;
  const isLost = isHere && (spot.kind === "area" || spot.kind === "idea") && !area;
  const filter = chosen && chosen.area === areaId ? chosen.filter : "all";
  const place: Place | null =
    !isHere || isLost ? null
    : root ? `idea:${root.id}`
    : spot.kind === "area" ? `area:${spot.id}`
    : spot.kind === "idea" ? null
    : spot.kind;

  const go = useCallback((next: Spot, toShop?: number) => {
    const now = latest();
    const target = toShop ?? now?.shop.id;
    if (target === undefined) return;
    const from = readSpot(new URLSearchParams(window.location.search));
    if (now && target === now.shop.id && next.kind === "idea" && from.kind === "idea") {
      const kin = family(now.pieces);
      const [here, there] = [kin.get(from.id), kin.get(next.id)];
      if (here && there && kin.root(here) === kin.root(there)) {
        swap({ spot: next, shopId: target });
        return;
      }
    }
    leave({ spot: next, shopId: target }, next.kind === "idea" && from.kind === "idea");
  }, [latest, leave, swap]);

  /* A lead archived this shop while you were in it. */
  const isListed = shops.some(({ id }) => id === data?.shop.id);
  const wasIn = useRef<string | null>(null);
  const moveOut = useEffectEvent((name: string) => {
    const next = shops.at(-1);
    say(`${name} was archived.`);
    setAsked(null);
    if (next) leave({ spot: HUB, shopId: next.id });
    else toStart();
  });
  useEffect(() => {
    if (wasIn.current && !isListed) moveOut(wasIn.current);
    wasIn.current = isListed ? (data?.shop.name ?? null) : null;
  }, [isListed, data?.shop.name]);

  const lastArea = useRef<Area | null>(null);
  const stepBack = useEffectEvent(() => {
    if (!data) return;
    const before = lastArea.current;
    const isThere = data.areas.some(({ id }) => id === before?.id);
    say(
      spot.kind === "idea" ? "That idea isn’t here any more."
      : before && spot.kind === "area" && before.id === spot.id ? `${before.name} was archived.`
      : "That subsystem isn’t here any more.",
    );
    swap({ spot: before && isThere ? { kind: "area", id: before.id } : HUB, shopId: data.shop.id });
  });
  useEffect(() => {
    if (area) lastArea.current = area;
    if (isLost) stepBack();
  }, [area, isLost]);

  const closePanel = useEffectEvent(() => {
    if (!data || !root) return;
    say("That card was taken away.");
    swap({ spot: { kind: "idea", id: root.id }, shopId: data.shop.id });
  });
  useEffect(() => {
    if (isCardGone) closePanel();
  }, [isCardGone]);

  /* An idea is flat. Someone who came by its link only gets the 3D when they walk into the shop. */
  const [wantsWorld, setWantsWorld] = useState(false);
  if (!wantsWorld && spot.kind !== "idea") setWantsWorld(true);
  const hasWorld = wantsWorld && !noWorld;

  /* The world says where your bear is. Without one, the page does. */
  const loadedShop = data?.shop.id;
  useEffect(() => {
    if (!hasWorld && place && loadedShop !== undefined)
      move({ shopId: loadedShop, place, x: 0, z: 0, toX: 0, toZ: 0 });
  }, [hasWorld, place, loadedShop, move]);

  /* The server counts the flags with the page. After that the stream says when it changes. */
  useEffect(() => applyFlags(counted.open), [counted, applyFlags]);
  /* Coming back from "Who did what". This page was kept meanwhile, but it didn't listen, so the count can be old. */
  const wasAway = useRef(false);
  useEffect(() => {
    if (me.isLead && wasAway.current) router.refresh();
    return () => {
      wasAway.current = true;
    };
  }, [me.isLead, router]);

  const frame = useRef<HTMLDivElement>(null);
  const isFirst = useRef(true);
  useEffect(() => {
    if (!place) return;
    if (!isFirst.current && (!document.activeElement || document.activeElement === document.body))
      frame.current?.focus({ preventScroll: true });
    isFirst.current = false;
  }, [place]);

  const picked = card && card !== root ? card : null;
  const rootId = root?.id;
  const pick = useCallback((pieceId: number | null) => {
    const id = pieceId ?? rootId;
    const now = latest();
    if (id && now) swap({ spot: { kind: "idea", id }, shopId: now.shop.id });
  }, [rootId, latest, swap]);

  const escape = useEffectEvent(() => {
    if (picked) pick(null);
    else if (root) go({ kind: "area", id: root.areaId });
    // Not from the bench: a robot can take a while to put together.
    else if (spot.kind === "area" || spot.kind === "dressing") go(HUB);
  });
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector(OPEN_LAYER)) return;
      if (event.target instanceof Element && event.target.matches(TYPING)) return;
      escape();
    };
    // Before anything open closes itself, so that one press only does one thing.
    window.addEventListener("keydown", press, { capture: true });
    return () => window.removeEventListener("keydown", press, { capture: true });
  }, []);

  const onGo = (next: Go) => {
    if (next.to === "area" || next.to === "idea") go({ kind: next.to, id: next.id });
    else if (next.to === "new-idea") {
      if (area) openDialog({ kind: "choose", areaId: area.id });
    } else go({ kind: next.to });
  };
  const closeDialog = useCallback(() => setAsked(null), []);

  /** Where the keyboard was before the dialog. */
  const opener = useRef<HTMLElement | null>(null);
  const openDialog = useCallback((next: Asked) => {
    // One dialog can lead to the next. The way back is from the first.
    if (!document.querySelector("[data-slot='dialog-content']")) opener.current = findOpener();
    setAsked(next);
  }, []);
  useEffect(() => {
    if (asked) return;
    const { activeElement } = document;
    if (opener.current && (!activeElement || activeElement === document.body))
      // The button can be gone, together with the card it was on.
      (opener.current.isConnected ? opener.current : frame.current)?.focus({ preventScroll: true });
    opener.current = null;
  }, [asked]);

  const flaggedList = data?.flagged;
  const flagged = useMemo(() => new Set(flaggedList?.map(({ kind, id }) => `${kind} ${id}`)), [flaggedList]);
  const tools = useMemo<Tools>(
    () => ({ me, names, flagged, openedAt, actions, go, ask: openDialog, say, fail }),
    [me, names, flagged, openedAt, actions, go, openDialog, say, fail],
  );
  const now = useMemo(
    () => data && { shops, data, family: rootId ? kin : shownKin },
    [shops, data, kin, shownKin, rootId],
  );
  const people = useMemo(() => new Map(data?.people.map((person) => [person.id, person])), [data?.people]);

  if (!now || !data || !shown)
    return (
      <div className="sw size-full" style={VOTES}>
        <FirstRun isLead={me.isLead} addShop={actions.addShop} onMade={(id) => leave({ spot: HUB, shopId: id })} />
        <Messages toaster={toaster} />
      </div>
    );

  const roots = area ? shownKin.ideas(area.id) : [];
  const fits = FILTERS.find(({ id }) => id === filter)?.fits;
  const doors = roots.filter((one) => fits?.(one, shownKin));
  const hint =
    spot.kind === "hub"
      ? data.areas.length === 0
        ? me.isLead ? "Nothing here yet. Add the first subsystem." : "Nothing here yet. A lead can add subsystems."
        : noWorld ? "Tap a subsystem to go in."
        : "Tap a circle to go in. Circles grow as people add to them."
      : spot.kind === "area"
        ? roots.length === 0 ? "Nothing here yet. Hang the first one."
          : doors.length === 0 ? "Nothing matches that. Try All ideas."
          : noWorld ? "Tap an idea to open it."
          : "Each stack is one idea. Tap one to open it."
        : noWorld && spot.kind === "dressing" ? "This browser can’t draw your bear, but everyone else sees what you pick."
        : "";
  /** Tips make room on a phone. These don't. */
  const isNews = /^(Nothing|This)/.test(hint);

  return (
    <ToolsContext value={tools}>
      <ShopContext value={now}>
        <div
          ref={frame}
          tabIndex={-1}
          data-tall={spot.kind === "dressing" || spot.kind === "bench" || undefined}
          className="sw size-full outline-none!"
          style={VOTES}
          aria-label={area?.name ?? data.shop.name}
          role="region"
        >
          <h1 className="sr-only">Shop World</h1>
          {hasWorld && (
            <div className="sw-fill" inert={spot.kind === "idea" || spot.kind === "bench"}>
              <WorldView
                me={me}
                place={place}
                data={shown}
                filter={filter}
                bears={bears}
                onGo={onGo}
                onMove={move}
                onFail={() => setNoWorld(true)}
              />
            </div>
          )}
          {noWorld && isHere && (spot.kind === "hub" || spot.kind === "area") && (
            <div className="sw-fill" style={area ? { background: areaTint(area)[0] } : undefined}>
              <PlainView area={area} filter={filter} />
            </div>
          )}

          <Crumbs
            shops={shops}
            shop={data.shop}
            spot={spot}
            area={area}
            root={root ?? null}
            openFlags={openFlags}
            onBack={canGoBack ? goBack : null}
          />
          {hint && <p className="sw-hint" data-always={isNews || undefined}>{hint}</p>}

          {spot.kind !== "dressing" && spot.kind !== "bench" && <Notices notices={data.notices} />}
          {spot.kind === "area" && area && (
            <>
              {!noWorld && (
                <ul className="sw-doors" aria-label={`Ideas in ${area.name}`}>
                  {doors.map(({ id, title }) => (
                    <li key={id}>
                      <Button onClick={() => go({ kind: "idea", id })}>{title}</Button>
                    </li>
                  ))}
                </ul>
              )}
              <RoomDock area={area} filter={filter} onFilter={(next) => setChosen({ area: area.id, filter: next })} />
            </>
          )}
          {spot.kind === "hub" && <FloorDock />}
          {root && isHere && (
            <>
              <IdeaPage key={root.id} root={root} picked={picked} bears={bears} onPick={pick} />
              <IdeaDock root={root} canCarry={shops.length > 1} />
            </>
          )}
          {spot.kind === "dressing" && (
            <DressingRoom look={me.look} onChange={dress} onDone={() => go(HUB)} />
          )}
          {spot.kind === "bench" && isHere && (
            <div className="absolute inset-0 z-7 bg-(--toolbox-paper) pt-[72px]">
              <Bench
                shop={data.shop}
                me={me}
                data={shown}
                people={people}
                onOpenIdea={(id) => go({ kind: "idea", id })}
                onClose={() => go(HUB)}
                onBuild={(build) => apply({ type: "build", build, people: [] }, data.shop.id)}
              />
            </div>
          )}

          <div className="sw-veil" data-on={fading || !isHere || undefined} />
          {asked && <Dialogs asked={asked} onClose={closeDialog} />}
          <Messages toaster={toaster} />
        </div>
      </ShopContext>
    </ToolsContext>
  );
}
