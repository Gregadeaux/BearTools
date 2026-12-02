import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "hello",
  name: "Hello",
  description: "The smallest possible app: type a name, get a greeting.",
  accent: "amber",
  status: "live",
  usesDatabase: false,
  authors: ["BearTools maintainers"],
});
