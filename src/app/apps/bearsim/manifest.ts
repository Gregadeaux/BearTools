import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "bearsim",
  name: "BearSim",
  description: "Download the robotics simulator for driver practice and LAN matches.",
  accent: "amber",
  status: "live",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
