import { Suspense, type ReactNode } from "react";
import { visibleApps } from "@/lib/apps/registry";
import { Breadcrumb } from "./breadcrumb";
import { MembersOnly } from "./members-only";
import { MobileNav } from "./mobile-nav";
import { Brand, SidebarNav } from "./sidebar-nav";

/** The frame around every page: sidebar on wide screens, a menu button on narrow ones. */
export function DashboardShell({ children }: { children: ReactNode }) {
  const apps = visibleApps();

  return (
    <div className="flex min-h-dvh">
      <Suspense>
        <MembersOnly>
          <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-6 overflow-y-auto border-r border-border bg-sidebar p-4 lg:flex">
            <div className="flex h-8 items-center px-1">
              <Brand />
            </div>
            <Suspense>
              <SidebarNav apps={apps} />
            </Suspense>
          </aside>
        </MembersOnly>
      </Suspense>

      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense>
          <MembersOnly>
            <header className="sticky top-0 z-10 flex h-14 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur sm:px-6">
              <div className="lg:hidden">
                <Suspense>
                  <MobileNav apps={apps} />
                </Suspense>
              </div>
              <Suspense>
                <Breadcrumb apps={apps} />
              </Suspense>
            </header>
          </MembersOnly>
        </Suspense>
        <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-8 sm:px-6">
          {children}
        </main>
      </div>
    </div>
  );
}
