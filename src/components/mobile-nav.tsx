"use client";

import {
  Drawer,
  DrawerBackdrop,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@ui-sdk/react/drawer";
import { useState } from "react";
import type { AppManifest } from "@/lib/apps/types";
import { SidebarNav } from "./sidebar-nav";

/** The sidebar as a slide-in sheet, for screens too narrow to show it. */
export function MobileNav({ apps }: { apps: AppManifest[] }) {
  const [open, setOpen] = useState(false);

  return (
    <Drawer side="left" open={open} onOpenChange={setOpen}>
      <DrawerTrigger aria-label="Open menu">
        <svg
          viewBox="0 0 24 24"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      </DrawerTrigger>
      <DrawerBackdrop />
      <DrawerContent className="bg-sidebar">
        <DrawerTitle>BearTools</DrawerTitle>
        <SidebarNav apps={apps} onNavigate={() => setOpen(false)} />
      </DrawerContent>
    </Drawer>
  );
}
