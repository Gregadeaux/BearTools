import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "parts",
  name: "Parts Library",
  description:
    "Gives Claude real vendor parts by number or description: CAD, dimensions and advice.",
  accent: "violet",
  status: "draft",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
