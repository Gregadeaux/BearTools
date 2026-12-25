import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { NEXT_COOKIE, safeNext } from "@/lib/auth/next-path";
import { getAuthClient, publicOrigin } from "@/lib/auth/server";

/** Google sends people back here, by way of BearParts' Supabase project. */
export async function GET(request: NextRequest) {
  const origin = await publicOrigin();
  const store = await cookies();
  const next = safeNext(store.get(NEXT_COOKIE)?.value);
  store.delete({ name: NEXT_COOKIE, path: "/auth" });

  const code = request.nextUrl.searchParams.get("code");
  if (code) {
    const client = await getAuthClient();
    const { error } = await client.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(origin + next, 303);
  }
  return NextResponse.redirect(`${origin}/login?error=1`, 303);
}
