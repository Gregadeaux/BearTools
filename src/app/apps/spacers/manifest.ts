import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "spacers",
  name: "Spacer Maker",
  description:
    "Make spacers to 3D print, one at a time or a whole bed at once, as STL or STEP files.",
  accent: "teal",
  status: "live",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
