import { Suspense, type ReactNode } from "react";
import { MembersOnly } from "./members-only";
import { ToolboxHeader } from "./toolbox-header";

export function DashboardShell({ children }: { children: ReactNode }) {
  return (
    <div data-toolbox className="min-h-dvh bg-(--toolbox-paper) text-(--toolbox-ink)">
      <Suspense>
        <MembersOnly>
          <ToolboxHeader withMenu />
        </MembersOnly>
      </Suspense>
      <main className="dashboard-main mx-auto w-full">{children}</main>
    </div>
  );
}
