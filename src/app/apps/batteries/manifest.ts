import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "batteries",
  name: "Battery Health",
  description:
    "Log each battery's Battery Beak readings and watch its health over time.",
  accent: "green",
  status: "draft",
  usesDatabase: true,
  authors: ["BearTools maintainers"],
});
