import "server-only";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";
import type { Member } from "./access";
import { publicOrigin } from "./server";

/**
 * Lets Claude act for a member who connected it. Claude finds the sign-in through mcpMetadata, the person says
 * yes on /oauth/consent, and Claude then sends a token that whoConnected checks. The tokens come from BearParts'
 * Supabase project, whose database lets them do nothing but ask who the person is (its migration 0031).
 */

/** MCP addresses people can connect. src/proxy.ts must let these through, because they check the token themselves. */
const MCP_PATHS = ["/apps/parts/mcp", "/apps/shop-world/mcp"];

const METADATA = "/.well-known/oauth-protected-resource";

/** Tells Claude where to sign in for one MCP address. Null for any other address. */
export async function mcpMetadata(path: string) {
  if (!MCP_PATHS.includes(path)) return null;
  return {
    // Claude refuses the answer unless this is exactly the address the person entered.
    resource: (await publicOrigin()) + path,
    authorization_servers: [`${SUPABASE_URL}/auth/v1`],
    bearer_methods_supported: ["header"],
    scopes_supported: ["email"],
  };
}

/** The WWW-Authenticate header that makes Claude offer to sign in. */
export async function signInHeader(path: string, tokenRefused: boolean) {
  const metadata = `resource_metadata="${await publicOrigin()}${METADATA}${path}"`;
  return `Bearer ${tokenRefused ? 'error="invalid_token", ' : ""}${metadata}`;
}

/**
 * Whose Claude this is, asked every time so that taking someone's access away counts right away.
 * "refused": the token is wrong or expired. "not-member": the person isn't approved. "unknown": no answer, so nobody gets in.
 */
export async function whoConnected(
  token: string,
): Promise<Member | "refused" | "not-member" | "unknown"> {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/connected_member`, {
      method: "POST",
      headers: {
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: "{}",
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    const body: unknown = await response.json();
    if (response.status === 401) return "refused";
    if (!response.ok || !Array.isArray(body)) {
      console.error("connected apps: BearParts answered", response.status, body);
      return "unknown";
    }
    if (!body[0]) return "not-member";
    const { id, display_name, role } = body[0];
    return { id, name: String(display_name), role };
  } catch (error) {
    console.error("connected apps: BearParts did not answer", error);
    return "unknown";
  }
}

/**
 * Where a yes may be sent. Anyone can register an app with Supabase under any name, so the name proves nothing;
 * the address does. "computer" is a program on the person's own computer, which is how Claude Code signs in.
 */
export function claudeAt(address: string): "claude" | "computer" | null {
  if (!URL.canParse(address)) return null;
  const { protocol, host, hostname, pathname, username, password } = new URL(address);
  if (username || password) return null;
  if (protocol === "https:" && pathname === "/api/mcp/auth_callback")
    return host === "claude.ai" || host === "claude.com" ? "claude" : null;
  if (protocol === "http:" && pathname === "/callback")
    return hostname === "localhost" || hostname === "127.0.0.1" ? "computer" : null;
  return null;
}
