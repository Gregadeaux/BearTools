"use client";

import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import type { PersonId } from "../_lib/types";
import { useTools } from "./shop-context";
import { nameOf, whoWord } from "../_lib/words";

/** The first few names, which open into all of them. Nothing when there is nobody. */
export function Names({
  ids, title, before = "", most = 2,
}: {
  ids: PersonId[];
  title: string;
  before?: string;
  most?: number;
}) {
  const { names, me } = useTools();
  if (ids.length === 0) return null;
  return (
    <Popover>
      <PopoverTrigger className="sw-who">
        {before}
        {whoWord(names, ids, me.id, most)}
      </PopoverTrigger>
      <PopoverContent>
        <PopoverTitle>{title}</PopoverTitle>
        <ul className="sw-names">
          {ids.map((id) => (
            <li key={id}>
              {nameOf(names, id)}
              {id === me.id && " (you)"}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
