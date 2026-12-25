import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { NEXT_COOKIE, safeNext } from "@/lib/auth/next-path";
import { getAuthClient, publicOrigin } from "@/lib/auth/server";

/** The "Sign in with Google" button posts here. */
export async function POST(request: Request) {
  const next = safeNext(String((await request.formData()).get("next") ?? ""));
  const origin = await publicOrigin();
  const client = await getAuthClient();
  const { data, error } = await client.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback`,
      skipBrowserRedirect: true,
    },
  });
  if (error || !data.url)
    return NextResponse.redirect(`${origin}/login?error=1`, 303);

  (await cookies()).set(NEXT_COOKIE, next, {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/auth",
    maxAge: 600,
  });
  return NextResponse.redirect(data.url, 303);
}
