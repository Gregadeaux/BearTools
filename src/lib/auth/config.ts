/**
 * People sign in with the accounts of BearParts, our other site. Admins approve them there, on its Users page.
 * Both values are public by design: BearParts sends them to every browser, and its database rules decide what they can read.
 */
export const SUPABASE_URL =
  process.env.SUPABASE_URL ?? "https://lrufhxysqcrmthqzyqwq.supabase.co";
export const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY ??
  "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxydWZoeHlzcWNybXRocXp5cXdxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODY1NTY2NzYsImV4cCI6MjEwMjEzMjY3Nn0.WZzz__zCPyVKWiWaQbOHnqtbZxDxsH_UP8UNFNUyrow";

/** The robot archive, a separate Fly app shown at /robots. */
export const ROBOT_ARCHIVE_URL =
  process.env.ROBOT_ARCHIVE_URL ?? "https://beartools-robots.fly.dev";
