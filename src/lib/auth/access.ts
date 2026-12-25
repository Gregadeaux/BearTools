import { createHash } from "node:crypto";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

/** "unknown" means the accounts could not be reached, so nobody can be let in right now. */
export type Access = "member" | "pending" | "signed-out" | "unknown";

const MEMBER_ROLES = ["student", "lead", "admin"];

/** A yes is remembered this long, so a page with many files asks once. Taking someone's access away can take this long too. */
const REMEMBER_MS = 60_000;
const remembered = new Map<string, number>();

export function createAuthClient(cookies: CookieMethodsServer, https: boolean) {
  return createServerClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    cookies,
    cookieOptions: {
      httpOnly: true,
      sameSite: "lax",
      secure: https,
      path: "/",
    },
  });
}

/** Asks BearParts who this is and whether an admin approved them. Anything unexpected is a no. */
export async function checkAccess(
  client: ReturnType<typeof createAuthClient>,
): Promise<Access> {
  // The session comes from a cookie, so nothing in it is trusted until getUser confirms its token.
  const { data, error } = await client.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) return "unknown";
  const token = data.session?.access_token;
  if (!token) return "signed-out";

  const id = createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  if ((remembered.get(id) ?? 0) > now) return "member";

  const { data: found, error: userError } = await client.auth.getUser(token);
  if (userError && isAuthRetryableFetchError(userError)) return "unknown";
  if (!found.user) return "signed-out";

  const profile = await client
    .from("profiles")
    .select("role")
    .eq("id", found.user.id)
    .maybeSingle();
  if (profile.error) return "unknown";
  if (!MEMBER_ROLES.includes(profile.data?.role)) return "pending";

  if (remembered.size > 500) {
    for (const [key, until] of remembered)
      if (until <= now) remembered.delete(key);
  }
  remembered.set(id, now + REMEMBER_MS);
  return "member";
}
