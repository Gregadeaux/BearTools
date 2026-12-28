import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "parts",
  name: "Parts Library",
  description:
    "Gives Claude real vendor parts (CAD, dimensions and advice) and the robot archive to research.",
  accent: "violet",
  status: "draft",
  usesDatabase: true,
  authors: ["BearTools maintainers"],
});
