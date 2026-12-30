"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { NewShopDialog } from "./lead-dialogs";
import type { Actions } from "./shop-context";

/** Before there is any shop. */
export function FirstRun({
  isLead, addShop, onMade,
}: {
  isLead: boolean;
  addShop: Actions["addShop"];
  onMade(shopId: number): void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="sw-first">
      <h1 className="sr-only">Shop World</h1>
      <h2>{isLead ? "Make the first shop" : "There is no shop yet"}</h2>
      <p>
        {isLead
          ? "A shop is one season or one project. It has a circle for each subsystem, and everyone hangs their ideas in there."
          : "A lead needs to make the first shop. Then everyone can hang their ideas in it."}
      </p>
      {isLead ? (
        <Button data-variant="solid" onClick={() => setOpen(true)}>
          Make the first shop
        </Button>
      ) : (
        <Button onClick={() => window.location.reload()}>Look again</Button>
      )}
      {open && (
        <NewShopDialog areaNames={[]} addShop={addShop} onMade={onMade} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
