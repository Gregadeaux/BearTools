"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const HIDDEN_ON = ["/login", "/pending", "/oauth/consent"];

/** Leaves out the menu on the pages people see before they or their Claude are let in. This only tidies the page; src/proxy.ts does the locking. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return HIDDEN_ON.includes(pathname) ? null : children;
}
