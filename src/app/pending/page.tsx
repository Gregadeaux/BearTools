import type { Metadata } from "next";
import { Button } from "@ui-sdk/react/button";
import { Card } from "@/components/card";
import { SignOutButton } from "@/components/sign-out-button";

export const metadata: Metadata = { title: "Waiting for approval" };

export default function PendingPage() {
  return (
    <Card className="mx-auto mt-[12vh] flex max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold tracking-tight">
          Waiting for approval
        </h1>
        <p className="text-sm text-muted-foreground">
          You&apos;re signed in, but an admin has to approve your account before
          you can use BearTools. Ask a mentor, then check again.
        </p>
      </div>
      <form action="/" className="flex flex-col">
        <Button type="submit" data-variant="solid">
          Check again
        </Button>
      </form>
      <SignOutButton />
    </Card>
  );
}
