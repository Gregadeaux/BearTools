import type { ReactNode } from "react";
import type { AppManifest } from "@/lib/apps/types";

/** The title block every mini-app gets. Each app's layout.tsx wraps its pages in this. */
export function AppFrame({
  app,
  children,
}: {
  app: AppManifest;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-1 border-b border-border pb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{app.name}</h1>
        <p className="text-sm text-muted-foreground">{app.description}</p>
      </header>
      {children}
    </div>
  );
}
