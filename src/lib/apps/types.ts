export const APP_ACCENTS = [
  "amber",
  "rose",
  "violet",
  "blue",
  "teal",
  "green",
] as const;

export type AppAccent = (typeof APP_ACCENTS)[number];

export type AppManifest = {
  /** Folder name under src/app/apps and the URL: /apps/<slug>. Lowercase letters, digits and hyphens. */
  slug: string;
  /** Only for an app that runs on another server: a path on this site or a full https address. It then has no folder under src/app/apps. */
  href?: string;
  /** Shown in the sidebar, on the overview page and at the top of the app. */
  name: string;
  /** One sentence saying what the app does. */
  description: string;
  /** The app's color: its icon, and anything in the app styled with text-accent or bg-accent-soft. */
  accent: AppAccent;
  /** "draft" apps are hidden from the sidebar and overview in production. */
  status: "draft" | "live";
  /** True when the app has a _db/schema.ts and reads or writes the database. */
  usesDatabase: boolean;
  /** Who to ask about this app. */
  authors: string[];
};

export function defineApp(manifest: AppManifest): AppManifest {
  return manifest;
}
