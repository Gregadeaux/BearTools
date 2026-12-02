import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "elevator",
  name: "Elevator Calculator",
  description:
    "See whether an FRC elevator reaches a goal height, and how much its stages overlap there.",
  accent: "blue",
  status: "draft",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
