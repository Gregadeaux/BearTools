"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const HIDDEN_ON = ["/", "/login", "/pending", "/oauth/consent"];

/** The toolbox has its own header. Sign-in and consent screens have no app navigation. This only tidies the page; src/proxy.ts does the locking. */
export function MembersOnly({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return HIDDEN_ON.includes(pathname) ? null : children;
}
