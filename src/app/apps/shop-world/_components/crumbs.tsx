"use client";

import { Button } from "@ui-sdk/react/button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { useRouter } from "next/navigation";
import { memo } from "react";
import type { Area, Piece, Shop } from "../_lib/types";
import { many } from "../_lib/words";
import { watchEdges } from "./edges";
import { MoreIcon } from "./icons";
import { useTools } from "./shop-context";
import { HUB, type Spot } from "./spot";

/** Where you are and the way back. On the shop floor: the other shops. */
export const Crumbs = memo(function Crumbs({
  shops, shop, spot, area, root, openFlags, onBack,
}: {
  shops: Shop[];
  shop: Shop;
  spot: Spot;
  area: Area | null;
  root: Piece | null;
  openFlags: number;
  /** To the idea you came from, when you got here through a link between ideas. */
  onBack: (() => void) | null;
}) {
  const { me, go, ask } = useTools();

  if (spot.kind === "hub")
    return (
      <nav ref={watchEdges} className="sw-crumbs" data-many="" aria-label="Shops">
        {shops.map(({ id, name }) => (
          <Button
            key={id}
            aria-current={id === shop.id ? "page" : undefined}
            onClick={() => id !== shop.id && go(HUB, id)}
          >
            {name}
          </Button>
        ))}
        {me.isLead && <Button onClick={() => ask({ kind: "new-shop" })}>New shop</Button>}
        {me.isLead && <LeadMenu area={null} openFlags={openFlags} />}
      </nav>
    );

  const here = root?.title ?? (spot.kind === "area" ? area?.name : spot.kind === "bench" ? "Snap bench" : "Dressing room");
  return (
    <nav className="sw-crumbs" aria-label="Where you are">
      <Button onClick={() => go(HUB)}>{shop.name}</Button>
      {root && area && <Button onClick={() => go({ kind: "area", id: area.id })}>{area.name}</Button>}
      {onBack && <Button onClick={onBack}>Back</Button>}
      <Button data-crumb="here" aria-current="page">
        <span className="sw-cut">{here}</span>
      </Button>
      {me.isLead && spot.kind === "area" && area && <LeadMenu area={area} openFlags={openFlags} />}
    </nav>
  );
});

function LeadMenu({ area, openFlags }: { area: Area | null; openFlags: number }) {
  const { ask } = useTools();
  const router = useRouter();
  const thing = area ? "subsystem" : "shop";
  const choose = (value: string) => {
    if (value === "activity") router.push("/apps/shop-world/activity");
    if (value === "edit") ask(area ? { kind: "edit-area", area } : { kind: "edit-shop" });
    if (value === "archive") ask(area ? { kind: "archive-area", area } : { kind: "archive-shop" });
  };
  return (
    <Menu onAction={choose}>
      <MenuTrigger aria-label={openFlags > 0 ? `For leads, ${many(openFlags, "flag")}` : "For leads"}>
        <MoreIcon />
        {openFlags > 0 && !area && <span>{many(openFlags, "flag")}</span>}
      </MenuTrigger>
      <MenuContent>
        <MenuItem value="edit">Change this {thing}</MenuItem>
        <MenuItem value="archive">Archive this {thing}</MenuItem>
        <MenuItem value="activity">
          Who did what{openFlags > 0 && ` (${many(openFlags, "flag")})`}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}
