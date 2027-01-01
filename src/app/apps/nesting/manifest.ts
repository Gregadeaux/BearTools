import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "nesting",
  name: "Nesting Tool",
  description:
    "Arrange DXF and STEP parts on a sheet for the laser or CNC, using as little material as possible.",
  accent: "green",
  status: "draft",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
