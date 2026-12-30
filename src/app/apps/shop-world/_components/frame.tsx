"use client";

import { useSelectedLayoutSegment } from "next/navigation";
import type { ReactNode } from "react";

/** The shop itself fills the screen. Pages beside it, like the activity page, get the site's usual frame. */
export function Frame({ framed, children }: { framed: ReactNode; children: ReactNode }) {
  return useSelectedLayoutSegment() === null ? children : framed;
}
