import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "shop-world",
  name: "Shop World",
  description: "Share ideas for the robot, build on each other's, and snap the best ones together.",
  accent: "violet",
  status: "draft",
  usesDatabase: true,
  authors: ["BearTools maintainers"],
});
