import type { AppManifest } from "@/lib/apps/types";

const sizes = {
  sm: "size-6 text-xs",
  md: "size-9 text-sm",
  lg: "size-11 text-lg",
};

/** The app's first letter on a tile in its accent color. */
export function AppIcon({
  app,
  size = "md",
}: {
  app: Pick<AppManifest, "name" | "accent">;
  size?: keyof typeof sizes;
}) {
  return (
    <span
      aria-hidden="true"
      data-accent={app.accent}
      className={`inline-flex shrink-0 items-center justify-center rounded-ui bg-accent-soft font-semibold text-accent ${sizes[size]}`}
    >
      {app.name.charAt(0).toUpperCase()}
    </span>
  );
}
