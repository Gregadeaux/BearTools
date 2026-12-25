"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppManifest } from "@/lib/apps/types";
import { AppIcon } from "./app-icon";
import { AppLink } from "./app-link";
import { SignOutButton } from "./sign-out-button";

const linkClass =
  "flex items-center gap-2.5 rounded-ui px-2 py-1.5 text-sm no-underline transition-colors";
const idleClass = "text-muted-foreground hover:bg-muted hover:text-foreground";
const currentClass = "bg-accent-soft font-medium text-foreground";

export function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 font-semibold tracking-tight no-underline"
    >
      <span
        aria-hidden="true"
        className="inline-flex size-7 items-center justify-center rounded-ui bg-primary text-sm text-primary-foreground"
      >
        B
      </span>
      BearTools
    </Link>
  );
}

export function SidebarNav({
  apps,
  onNavigate,
}: {
  apps: AppManifest[];
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const onOverview = pathname === "/";

  return (
    <nav aria-label="Main" className="flex flex-col gap-6">
      <ul className="flex flex-col gap-0.5">
        <li>
          <Link
            href="/"
            onClick={onNavigate}
            aria-current={onOverview ? "page" : undefined}
            className={`${linkClass} ${onOverview ? currentClass : idleClass}`}
          >
            <span
              aria-hidden="true"
              className="inline-flex size-6 items-center justify-center"
            >
              <svg
                viewBox="0 0 24 24"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="3" width="7" height="9" rx="1" />
                <rect x="14" y="3" width="7" height="5" rx="1" />
                <rect x="14" y="12" width="7" height="9" rx="1" />
                <rect x="3" y="16" width="7" height="5" rx="1" />
              </svg>
            </span>
            Overview
          </Link>
        </li>
      </ul>

      <div className="flex flex-col gap-1.5">
        <h2 className="px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Apps
        </h2>
        <ul className="flex flex-col gap-0.5">
          {apps.map((app) => {
            const href = `/apps/${app.slug}`;
            const current =
              pathname === href || pathname.startsWith(`${href}/`);
            return (
              <li key={app.slug} data-accent={app.accent}>
                <AppLink
                  app={app}
                  onClick={onNavigate}
                  aria-current={current ? "page" : undefined}
                  className={`${linkClass} ${current ? currentClass : idleClass}`}
                >
                  <AppIcon app={app} size="sm" />
                  <span className="truncate">{app.name}</span>
                  {app.status === "draft" ? (
                    <span className="ml-auto text-xs text-muted-foreground">
                      Draft
                    </span>
                  ) : null}
                </AppLink>
              </li>
            );
          })}
        </ul>
      </div>

      <SignOutButton />
    </nav>
  );
}
