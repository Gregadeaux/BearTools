import type { Metadata } from "next";
import { Suspense } from "react";
import { Button } from "@ui-sdk/react/button";
import { Card } from "@/components/card";
import { safeNext } from "@/lib/auth/next-path";

export const metadata: Metadata = { title: "Sign in" };

async function SignInForm({
  searchParams,
}: Pick<PageProps<"/login">, "searchParams">) {
  const { next, error } = await searchParams;

  return (
    <form action="/auth/google" method="post" className="flex flex-col gap-4">
      <input
        type="hidden"
        name="next"
        value={safeNext(typeof next === "string" ? next : null)}
      />
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          That didn&apos;t work. Try signing in again.
        </p>
      ) : null}
      <Button type="submit" data-variant="solid">
        Sign in with Google
      </Button>
    </form>
  );
}

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <Card className="mx-auto mt-[12vh] flex max-w-sm flex-col gap-5">
      <div className="flex flex-col gap-1.5">
        <h1 className="text-xl font-semibold tracking-tight">
          Sign in to BearTools
        </h1>
        <p className="text-sm text-muted-foreground">
          Use the same Google account as for BearParts. New here? Sign in once,
          then ask an admin to approve you.
        </p>
      </div>
      <Suspense fallback={<div className="h-9" />}>
        <SignInForm searchParams={searchParams} />
      </Suspense>
    </Card>
  );
}
