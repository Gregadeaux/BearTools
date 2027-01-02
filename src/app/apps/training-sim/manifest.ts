import { defineApp } from "@/lib/apps/types";

export default defineApp({
  slug: "training-sim",
  name: "Training Sim",
  description: "Practice swerve driving against robots that play defense, from behind your driver station.",
  accent: "teal",
  status: "draft",
  usesDatabase: true,
  authors: ["BearTools maintainers"],
});
