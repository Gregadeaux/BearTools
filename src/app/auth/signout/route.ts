import { NextResponse } from "next/server";
import { getAuthClient, publicOrigin } from "@/lib/auth/server";

/** Signs out of BearTools in this browser. BearParts has its own sign-out. */
export async function POST() {
  await (await getAuthClient()).auth.signOut({ scope: "local" });
  return NextResponse.redirect(`${await publicOrigin()}/login`, 303);
}
