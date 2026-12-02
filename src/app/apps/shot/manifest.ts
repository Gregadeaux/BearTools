import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "shot",
  name: "Shot Calculator",
  description:
    "Work out the flywheel speed a shot needs, how forgiving it is, and the motors that can deliver it.",
  accent: "violet",
  status: "draft",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
