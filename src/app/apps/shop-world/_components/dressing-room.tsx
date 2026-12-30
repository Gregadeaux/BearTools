"use client";

import { Button } from "@ui-sdk/react/button";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Toggle } from "@ui-sdk/react/toggle";
import { useEffect, useEffectEvent, useRef, useState, type CSSProperties } from "react";
import { cleanLook, COLORS, FURS, ITEMS, PLAIN, type Color, type Look, type Slot } from "../_lib/look";
import type { LookThumbnail } from "../_three/view";

type Tab = "fur" | Slot;
const TABS: [Tab, string][] = [
  ["fur", "Fur"], ["shirt", "Shirts"], ["hat", "Hats"], ["wig", "Wigs"], ["glasses", "Glasses"], ["extra", "Extras"],
];
const MOST_UNDO = 40;

const thingsOf = (tab: Tab): readonly (readonly [string, string, ...string[]])[] =>
  tab === "fur" ? FURS : ITEMS[tab];

const isWorn = (look: Look, tab: Tab, id: string) =>
  tab === "extra" ? (look.extra as string[]).includes(id) : look[tab] === id;

/** The outfit with this thing put on, or taken off when it is an extra you already wear. */
function wear(look: Look, tab: Tab, id: string): Look {
  if (tab !== "extra") return cleanLook({ ...look, [tab]: id });
  const extra = isWorn(look, tab, id) ? look.extra.filter((one) => one !== id) : [...look.extra, id];
  return cleanLook({ ...look, extra });
}

function paint(look: Look, slot: Slot, color: Color): Look {
  const next: Record<string, unknown> = { ...look, [`${slot}Color`]: color };
  // A color without anything to color would look like nothing happened.
  if (slot === "extra" && look.extra.length === 0) next.extra = ["bow"];
  else if (slot !== "extra" && look[slot] === "none") next[slot] = ITEMS[slot][1][0];
  return cleanLook(next);
}

const anyOf = <T,>(list: ArrayLike<T>): T => list[Math.floor(Math.random() * list.length)];

function surprise(): Look {
  const color = () => anyOf(COLORS)[0];
  const some = (slot: "hat" | "wig" | "glasses", chance: number) =>
    Math.random() < chance ? anyOf(thingsOf(slot).slice(1))[0] : "none";
  return cleanLook({
    fur: anyOf(FURS)[0],
    shirt: anyOf(ITEMS.shirt)[0], shirtColor: color(),
    hat: some("hat", 0.7), hatColor: color(),
    wig: some("wig", 0.5), wigColor: color(),
    glasses: some("glasses", 0.6), glassesColor: color(),
    extra: ITEMS.extra.filter(() => Math.random() < 0.2).map(([id]) => id), extraColor: color(),
  });
}

/** Draws one small picture per frame, so the closet opens right away and fills up while you look. */
function useThumbnails(looks: Look[], slot: Tab): (string | undefined)[] {
  const [draw, setDraw] = useState<{ thumbnail: LookThumbnail } | null>(null);
  const [pictures, setPictures] = useState<ReadonlyMap<string, string>>(new Map());
  const wanted = looks.map((look) => `${slot} ${JSON.stringify(look)}`);
  const next = wanted.findIndex((key) => !pictures.has(key));
  const nextKey = next < 0 ? null : wanted[next];

  useEffect(() => {
    let here = true;
    import("../_three/thumbnail").then(
      ({ lookThumbnail }) => here && setDraw({ thumbnail: lookThumbnail }),
      () => undefined,
    );
    return () => {
      here = false;
    };
  }, []);

  const drawNext = useEffectEvent((key: string, thumbnail: LookThumbnail) => {
    try {
      const picture = thumbnail(looks[next], slot);
      setPictures((old) => new Map([...old].slice(-200)).set(key, picture));
    } catch {
      // No 3D in this browser. The names are enough to dress by.
      setDraw(null);
    }
  });
  useEffect(() => {
    if (!draw || nextKey === null) return;
    const frame = requestAnimationFrame(() => drawNext(nextKey, draw.thumbnail));
    return () => cancelAnimationFrame(frame);
  }, [draw, nextKey]);

  return wanted.map((key) => pictures.get(key));
}

function Things({ look, tab, onChange }: { look: Look; tab: Tab; onChange(look: Look): void }) {
  const things = thingsOf(tab);
  const pictures = useThumbnails(
    things.map(([id]) => (tab === "extra" ? cleanLook({ ...look, extra: [id] }) : cleanLook({ ...look, [tab]: id }))),
    tab,
  );
  return things.map(([id, name], index) => (
    <Toggle
      key={id}
      pressed={isWorn(look, tab, id)}
      onPressedChange={(next, details) => {
        // Only extras come off by tapping them again. The others have "None".
        if (!next && tab !== "extra") details.cancel();
        else onChange(wear(look, tab, id));
      }}
    >
      <span
        className="sw-thumb"
        style={pictures[index] ? { backgroundImage: `url(${pictures[index]})` } : undefined}
      />
      {name}
    </Toggle>
  ));
}

/** The closet, beside your bear. The 3D room next to it is drawn by the world. */
export function DressingRoom({
  look, onChange, onDone,
}: {
  look: Look;
  onChange(look: Look): void;
  onDone(): void;
}) {
  const [tab, setTab] = useState<Tab>("hat");
  const [past, setPast] = useState<Look[]>([]);
  const rack = useRef<HTMLDivElement>(null);

  const change = (next: Look) => {
    setPast((before) => [...before, look].slice(-MOST_UNDO));
    onChange(next);
  };
  const undo = () => {
    const before = past.at(-1);
    if (!before) return;
    setPast(past.slice(0, -1));
    onChange(before);
  };

  return (
    <div className="sw-dressing">
      <section className="sw-closet" aria-label="Closet">
        <header>
          <h2>Dress your bear</h2>
          <Button className="sw-plain" onClick={onDone}>
            Done
          </Button>
        </header>
        <div className="sw-knobs">
          <Button data-variant="solid" onClick={() => change(surprise())}>
            Surprise me
          </Button>
          <Button disabled={past.length === 0} focusableWhenDisabled onClick={undo}>
            Undo
          </Button>
          <Button onClick={() => change(PLAIN)}>Start over</Button>
        </div>
        <Tabs
          value={tab}
          onValueChange={(next) => {
            if (next) setTab(next as Tab);
            rack.current?.scrollTo(0, 0);
          }}
        >
          <TabsList className="sw-tabs" aria-label="What to put on">
            {TABS.map(([id, name]) => (
              <TabsTab key={id} value={id}>
                {name}
              </TabsTab>
            ))}
          </TabsList>
          {TABS.map(([id, name]) => (
            <TabsPanel key={id} value={id} className="sw-rack">
              {tab === id && (
                <>
                  {id !== "fur" && (
                    <RadioGroup
                      className="sw-dots"
                      aria-label={`Color of your ${name.toLowerCase()}`}
                      value={look[`${id}Color`]}
                      onValueChange={(next) => next && change(paint(look, id, next as Color))}
                    >
                      {COLORS.map(([color, colorName, value]) => (
                        <Radio
                          key={color}
                          value={color}
                          className="sw-dot"
                          aria-label={colorName}
                          title={colorName}
                          style={{ "--c": value } as CSSProperties}
                        />
                      ))}
                    </RadioGroup>
                  )}
                  <div ref={rack} className="sw-things" role="group" aria-label={name}>
                    <Things look={look} tab={id} onChange={change} />
                  </div>
                </>
              )}
            </TabsPanel>
          ))}
        </Tabs>
      </section>
    </div>
  );
}
