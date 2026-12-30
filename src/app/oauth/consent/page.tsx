import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { Button } from "@ui-sdk/react/button";
import { Card } from "@/components/card";
import { claudeAt } from "@/lib/auth/connected-apps";
import { getAuthClient, getMember } from "@/lib/auth/server";
import { answer } from "./_actions";

export const metadata: Metadata = { title: "Connect Claude" };

function Message({ title, children }: { title: string; children: string }) {
  return (
    <div className="flex flex-col gap-1.5">
      <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

async function Consent({ searchParams }: Pick<PageProps<"/oauth/consent">, "searchParams">) {
  await connection();
  const { authorization_id: id } = await searchParams;
  const member = await getMember();
  const { data } =
    member && typeof id === "string"
      ? await (await getAuthClient()).auth.oauth.getAuthorizationDetails(id)
      : { data: null };

  if (!member || typeof id !== "string" || !data)
    return (
      <Message title="This request has expired">
        Go back to Claude and connect again.
      </Message>
    );

  const address = "redirect_url" in data ? data.redirect_url : data.redirect_uri;
  const place = claudeAt(address);
  if (!place)
    return (
      <Message title="This isn't Claude">
        Another app asked to use your account. BearTools only connects to Claude, so nothing was shared.
      </Message>
    );
  // This person already said yes to this same connection, so Supabase doesn't ask twice.
  if ("redirect_url" in data) redirect(data.redirect_url);

  return (
    <>
      <Message title={place === "claude" ? "Connect Claude?" : "Connect Claude Code?"}>
        {place === "claude"
          ? "Claude will be able to look up parts and download their CAD files, read the robot archive, including teams' documents, and read everything in Shop World with the names of who said what, as you. It also sees your name and email, and nothing else."
          : "A program on this computer will be able to look up parts and download their CAD files, read the robot archive, including teams' documents, and read everything in Shop World with the names of who said what, as you. It also sees your name and email, and nothing else."}
      </Message>
      <p className="text-sm">
        Signed in as <strong className="font-medium">{member.name}</strong>. Only allow this if you
        just started it yourself.
      </p>
      <div className="flex gap-2">
        <form action={answer.bind(null, id, true)}>
          <Button type="submit" data-variant="solid">
            Allow
          </Button>
        </form>
        <form action={answer.bind(null, id, false)}>
          <Button type="submit">Cancel</Button>
        </form>
      </div>
    </>
  );
}

/** Supabase sends people here, by way of BearParts, when they connect Claude to one of our MCP addresses. */
export default function ConsentPage({ searchParams }: PageProps<"/oauth/consent">) {
  return (
    <Card className="mx-auto mt-[12vh] flex max-w-sm flex-col gap-5">
      <Suspense fallback={<div className="h-40" />}>
        <Consent searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}
