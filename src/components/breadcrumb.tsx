"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { AppManifest } from "@/lib/apps/types";

export function Breadcrumb({ apps }: { apps: AppManifest[] }) {
  const pathname = usePathname();
  const app = apps.find(
    (candidate) =>
      pathname === `/apps/${candidate.slug}` ||
      pathname.startsWith(`/apps/${candidate.slug}/`),
  );

  return (
    <nav aria-label="Breadcrumb" className="min-w-0 text-sm">
      <ol className="flex items-center gap-2">
        <li>
          {app ? (
            <Link
              href="/"
              className="text-muted-foreground no-underline hover:text-foreground"
            >
              Overview
            </Link>
          ) : (
            <span aria-current="page" className="font-medium">
              Overview
            </span>
          )}
        </li>
        {app ? (
          <>
            <li aria-hidden="true" className="text-muted-foreground">
              /
            </li>
            <li aria-current="page" className="truncate font-medium">
              {app.name}
            </li>
          </>
        ) : null}
      </ol>
    </nav>
  );
}
