import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "pulleys",
  name: "Pulley Maker",
  description:
    "Make 5 mm HTD belt pulleys to 3D print, one at a time or a whole bed at once, as STL or STEP files.",
  accent: "violet",
  status: "live",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
