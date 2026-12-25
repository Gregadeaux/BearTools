"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Leaves out the menu on the pages people see before they are let in. This only tidies the page; src/proxy.ts does the locking. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return pathname === "/login" || pathname === "/pending" ? null : children;
}
