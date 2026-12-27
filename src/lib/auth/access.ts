import { createHash } from "node:crypto";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

/** "unknown" means the accounts could not be reached, so nobody can be let in right now. */
export type Access = "member" | "pending" | "signed-out" | "unknown";

const MEMBER_ROLES = ["student", "lead", "admin"] as const;

/** An approved person, as BearParts knows them. */
export type Member = {
  id: string;
  /** People can change this themselves on BearParts. */
  name: string;
  role: (typeof MEMBER_ROLES)[number];
};

/** BearParts' own rule: leads and admins may do what students may not. */
export const isLead = ({ role }: Member) => role === "lead" || role === "admin";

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

type AuthClient = ReturnType<typeof createAuthClient>;

/** Asks BearParts whether an admin approved this person. Anything unexpected is a no. */
export async function checkAccess(client: AuthClient): Promise<Access> {
  // The session comes from a cookie, so nothing in it is trusted until getUser confirms its token.
  const { data, error } = await client.auth.getSession();
  if (error && isAuthRetryableFetchError(error)) return "unknown";
  const token = data.session?.access_token;
  if (!token) return "signed-out";

  const id = createHash("sha256").update(token).digest("hex");
  const now = Date.now();
  if ((remembered.get(id) ?? 0) > now) return "member";

  const found = await askWho(client, token);
  if (typeof found === "string") return found;

  if (remembered.size > 500) {
    for (const [key, until] of remembered)
      if (until <= now) remembered.delete(key);
  }
  remembered.set(id, now + REMEMBER_MS);
  return "member";
}

/** Asks who this is every time, so a changed role counts right away. Null for anyone who isn't a member. */
export async function findMember(client: AuthClient): Promise<Member | null> {
  const { data } = await client.auth.getSession();
  const token = data.session?.access_token;
  if (!token) return null;
  const found = await askWho(client, token);
  return typeof found === "string" ? null : found;
}

async function askWho(
  client: AuthClient,
  token: string,
): Promise<Member | Exclude<Access, "member">> {
  const { data, error } = await client.auth.getUser(token);
  if (error && isAuthRetryableFetchError(error)) return "unknown";
  if (!data.user) return "signed-out";

  const { id } = data.user;
  const profile = await client
    .from("profiles")
    .select("role, display_name")
    .eq("id", id)
    .maybeSingle();
  if (profile.error) return "unknown";
  const role = MEMBER_ROLES.find((one) => one === profile.data?.role);
  return role ? { id, name: String(profile.data?.display_name), role } : "pending";
}
