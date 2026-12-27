import "server-only";
import { cookies, headers } from "next/headers";
import { checkAccess, createAuthClient, findMember, type Member } from "./access";
import { isAuthOff } from "./off";

/** The address people see. Behind Fly, request.url holds the server's internal address instead. */
export async function publicOrigin(): Promise<string> {
  const list = await headers();
  const host = list.get("x-forwarded-host") ?? list.get("host");
  const proto = (list.get("x-forwarded-proto") ?? "http").split(",")[0];
  return `${proto}://${host}`;
}

/** The sign-in client for route handlers and server actions. */
export async function getAuthClient() {
  const store = await cookies();
  const https = (await publicOrigin()).startsWith("https:");
  return createAuthClient(
    {
      getAll: () => store.getAll(),
      setAll: (changes) =>
        changes.forEach(({ name, value, options }) =>
          store.set(name, value, options),
        ),
    },
    https,
  );
}

/**
 * Call this first in every server action. src/proxy.ts already keeps strangers out of every page;
 * this is the second lock on the actions that change data.
 */
export async function requireMember(): Promise<void> {
  if (isAuthOff()) return;
  if ((await checkAccess(await getAuthClient())) !== "member")
    throw new Error("Sign in with an approved account first.");
}

/**
 * Who is asking: their name and role. For apps where that matters; requireMember is enough for the rest.
 * Null for anyone who isn't an approved member. Without sign-in (`npm run dev`) it is a made-up admin.
 */
export async function getMember(): Promise<Member | null> {
  if (isAuthOff()) return { id: "local", name: "Local developer", role: "admin" };
  return findMember(await getAuthClient());
}
