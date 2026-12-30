"use client";

import dynamic from "next/dynamic";

/** The shop needs the browser for everything it shows: its size, its 3D and the clock of the person looking. */
export const ShopWorld = dynamic(() => import("./shop-world"), {
  ssr: false,
  loading: () => <p className="grid h-full place-items-center">Opening the shop…</p>,
});
