import { NextResponse, type NextRequest } from "next/server";
import { checkAccess, createAuthClient } from "@/lib/auth/access";
import { ROBOT_ARCHIVE_URL } from "@/lib/auth/config";
import { isAuthOff } from "@/lib/auth/off";

/**
 * Runs before every page, file and server action. Only approved members get past it.
 * Everything not listed here is locked, so a new app is private without doing anything.
 */
const PUBLIC_PATHS = new Set([
  "/api/health", // Fly's health check
  "/login",
  "/auth/google",
  "/auth/callback",
  "/auth/signout",
]);

/**
 * Addresses Claude opens for the Parts Library and Shop World. Claude has no cookie, so they check its token
 * or a signed link themselves, and refuse everyone else.
 */
const CHECKS_ITSELF = /^\/apps\/(?:parts\/(?:mcp(?:\/[^/]+)?|files\/[^/]+)|shop-world\/mcp)$/;

/** Tells Claude where to sign in. It holds nothing private. */
const SIGN_IN_INFO = "/.well-known/oauth-protected-resource/";

const isRobots = (path: string) =>
  path === "/robots" || path.startsWith("/robots/");

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Any response passes the request on with these headers. A visitor can't bring their own archive key.
  const headers = new Headers(request.headers);
  headers.delete("x-beartools-key");

  const open = () => {
    if (!isRobots(pathname)) return NextResponse.next({ request: { headers } });
    // The archive only answers BearTools, which proves itself with a shared key. It never sees anyone's sign-in.
    const forward = new Headers(headers);
    forward.delete("cookie");
    forward.set("x-beartools-key", process.env.ROBOT_ARCHIVE_KEY ?? "");
    return NextResponse.rewrite(new URL(pathname + search, ROBOT_ARCHIVE_URL), {
      request: { headers: forward },
    });
  };

  if (
    isAuthOff() ||
    PUBLIC_PATHS.has(pathname) ||
    pathname.startsWith(SIGN_IN_INFO) ||
    CHECKS_ITSELF.test(pathname)
  )
    return open();

  const changes: Parameters<NextResponse["cookies"]["set"]>[] = [];
  const https = (request.headers.get("x-forwarded-proto") ?? "").startsWith(
    "https",
  );
  const client = createAuthClient(
    {
      getAll: () => request.cookies.getAll(),
      // Called when a session is renewed: this request and the browser both need the new one.
      setAll: (list) => {
        for (const { name, value, options } of list) {
          request.cookies.set(name, value);
          changes.push([name, value, options]);
        }
        headers.set("cookie", request.cookies.toString());
      },
    },
    https,
  );
  const access = await checkAccess(client);

  const finish = (response: NextResponse) => {
    for (const change of changes) response.cookies.set(...change);
    return response;
  };
  const go = (path: string) => {
    const url = request.nextUrl.clone();
    url.pathname = path;
    url.search = "";
    return url;
  };

  if (access === "member")
    return finish(
      pathname === "/pending" ? NextResponse.redirect(go("/"), 303) : open(),
    );

  // Files and data loaded by a page get a plain answer instead of a sign-in page.
  const mode = request.headers.get("sec-fetch-mode");
  const isPage =
    request.method === "GET" &&
    (mode === "navigate" ||
      request.headers.has("rsc") ||
      (!mode && (request.headers.get("accept") ?? "").includes("text/html")));

  if (access === "unknown")
    return finish(
      new NextResponse(
        "Accounts can't be checked right now. Try again in a minute.",
        { status: 503, headers: { "Retry-After": "30" } },
      ),
    );
  if (access === "pending" && pathname === "/pending") return finish(open());
  if (!isPage && request.method === "GET")
    return finish(new NextResponse("Sign in first.", { status: 401 }));

  if (access === "pending")
    return finish(NextResponse.redirect(go("/pending"), 303));
  const login = go("/login");
  if (pathname !== "/" && pathname !== "/pending" && request.method === "GET") {
    const wanted = new URLSearchParams(search);
    wanted.delete("_rsc");
    const query = wanted.toString();
    login.searchParams.set("next", pathname + (query ? `?${query}` : ""));
  }
  return finish(NextResponse.redirect(login, 303));
}

export const config = {
  // Scripts, styles and fonts of the site itself are the only files that skip the check.
  matcher: ["/((?!_next/static/|favicon\\.ico$).*)"],
};
