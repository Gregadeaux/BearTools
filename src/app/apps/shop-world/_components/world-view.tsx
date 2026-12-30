"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Me, Move, Person, Place, ShopData } from "../_lib/types";
import type { FilterId, Go, World } from "../_three/view";
import type { Bears } from "./bears";
import { useCalm } from "./use-calm";

/** The 3D shop. It stays alive while the page is open, also behind an idea, so coming back is instant. */
export function WorldView({
  me, place, data, filter, bears, onGo, onMove, onFail,
}: {
  me: Me;
  /** Null while another shop is on its way. */
  place: Place | null;
  data: ShopData;
  filter: FilterId;
  bears: Bears;
  onGo(go: Go): void;
  onMove(move: Move): void;
  onFail(): void;
}) {
  const host = useRef<HTMLDivElement>(null);
  const [world, setWorld] = useState<World | null>(null);
  const shown = useRef("");
  const calm = useCalm();
  const { look } = me;

  const go = useEffectEvent(onGo);
  const move = useEffectEvent(onMove);
  const fail = useEffectEvent(onFail);
  const whoIAm = useEffectEvent(() => me);

  useEffect(() => {
    let made: World | null = null;
    let wanted = true;
    import("../_three/world").then(({ createWorld }) => {
      if (!wanted || !host.current) return;
      made = createWorld(host.current, {
        me: whoIAm(),
        calm,
        onGo: (next) => go(next),
        onMove: (next) => move(next),
      });
      shown.current = "";
      setWorld(made);
    }).catch(() => fail());
    return () => {
      wanted = false;
      made?.dispose();
      setWorld(null);
    };
  }, [calm]);

  useEffect(() => {
    world?.setLook(look);
  }, [world, look]);

  const { people } = data;
  useEffect(() => {
    if (!world) return;
    const byId = new Map<number, Person>(people.map((person) => [person.id, person]));
    const show = () => world.setBears(bears.all(), byId);
    show();
    return bears.listen(show);
  }, [world, bears, people]);

  useEffect(() => {
    if (!world || !place) return;
    const here = `${data.shop.id} ${place}`;
    if (shown.current === here) world.update(data, filter);
    else world.show(place, data, filter);
    shown.current = here;
  }, [world, place, data, filter]);

  return <div ref={host} className="sw-fill" />;
}
