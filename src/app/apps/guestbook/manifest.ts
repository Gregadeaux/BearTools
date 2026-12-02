import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "guestbook",
  name: "Guestbook",
  description: "Leave a short message. Shows how an app uses the database.",
  accent: "teal",
  status: "live",
  usesDatabase: true,
  authors: ["BearTools maintainers"],
});
