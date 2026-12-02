import type { AppManifest } from "./types";
import guestbook from "@/app/apps/guestbook/manifest";
import hello from "@/app/apps/hello/manifest";

/**
 * Every mini-app, in the order the home page shows them.
 * `npm run new:app` adds a line here; `npm run check:apps` fails if a folder is missing.
 */
export const apps: AppManifest[] = [
  hello,
  guestbook,
  // new-app:insert (keep this line; the generator adds apps above it)
];

export function visibleApps(): AppManifest[] {
  if (process.env.NODE_ENV !== "production") return apps;
  return apps.filter((app) => app.status === "live");
}
