import type { ReactNode } from "react";
import type { AppManifest } from "@/lib/apps/types";
import { AppIcon } from "./app-icon";

/**
 * The title block every mini-app gets. Each app's layout.tsx wraps its pages in this.
 * It also sets the app's accent color, so text-accent and bg-accent-soft work inside.
 */
export function AppFrame({
  app,
  children,
}: {
  app: AppManifest;
  children: ReactNode;
}) {
  return (
    <div data-accent={app.accent} className="flex flex-col gap-8">
      <header className="flex items-center gap-4">
        <AppIcon app={app} size="lg" />
        <div className="flex min-w-0 flex-col">
          <h1 className="text-2xl font-semibold tracking-tight">{app.name}</h1>
          <p className="text-sm text-muted-foreground">{app.description}</p>
        </div>
      </header>
      {children}
    </div>
  );
}
