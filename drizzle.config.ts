import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "sqlite",
  // Each mini-app keeps its own tables next to its code.
  schema: "./src/app/apps/*/_db/schema.ts",
  out: "./drizzle",
  dbCredentials: {
    url: process.env.DATABASE_URL || "file:./data/beartools.db",
  },
});
