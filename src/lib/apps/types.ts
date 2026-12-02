export type AppManifest = {
  /** Folder name under src/app/apps and the URL: /apps/<slug>. Lowercase letters, digits and hyphens. */
  slug: string;
  /** Shown on the home page and at the top of the app. */
  name: string;
  /** One sentence saying what the app does. */
  description: string;
  /** "draft" apps are hidden from the home page in production. */
  status: "draft" | "live";
  /** True when the app has a _db/schema.ts and reads or writes the database. */
  usesDatabase: boolean;
  /** Who to ask about this app. */
  authors: string[];
};

export function defineApp(manifest: AppManifest): AppManifest {
  return manifest;
}
