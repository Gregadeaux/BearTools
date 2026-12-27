"use server";

import { redirect } from "next/navigation";
import { claudeAt } from "@/lib/auth/connected-apps";
import { getAuthClient, requireMember } from "@/lib/auth/server";

/** Sends the person's answer to Supabase, then sends them back to Claude. */
export async function answer(id: string, allow: boolean): Promise<void> {
  await requireMember();
  const { oauth } = (await getAuthClient()).auth;

  // The page checked this too, but an action can be called without the page.
  const { data } = await oauth.getAuthorizationDetails(id);
  const address = data && ("redirect_url" in data ? data.redirect_url : data.redirect_uri);
  if (!address || !claudeAt(address)) redirect("/oauth/consent");
  if ("redirect_url" in data) redirect(data.redirect_url);

  const options = { skipBrowserRedirect: true };
  const result = allow
    ? await oauth.approveAuthorization(id, options)
    : await oauth.denyAuthorization(id, options);
  redirect(result.data?.redirect_url ?? "/oauth/consent");
}
