"use client";

import { Button } from "@ui-sdk/react/button";
import { getBlock } from "../_lib/blocks";
import { bringBlock } from "./bench/visit";
import { useShopNow, useTools } from "./shop-context";

/** Opens the bench with this block on the robot that is there. */
export function TryBlock({ block }: { block: string }) {
  const { data } = useShopNow();
  const { go } = useTools();
  if (!getBlock(block)) return null;
  return (
    <Button
      onClick={() => {
        bringBlock(data.shop.id, block);
        go({ kind: "bench" });
      }}
    >
      Try it on the bench
    </Button>
  );
}
