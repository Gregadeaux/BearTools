import Link from "next/link";
import type { ComponentProps } from "react";
import type { AppManifest } from "@/lib/apps/types";

/** A link to an app. An app on another server needs a full page load, so it gets a plain link. */
export function AppLink({
  app,
  ...props
}: Omit<ComponentProps<"a">, "href"> & {
  app: Pick<AppManifest, "slug" | "href">;
}) {
  if (app.href) return <a href={app.href} {...props} />;
  return <Link href={`/apps/${app.slug}`} {...props} />;
}
