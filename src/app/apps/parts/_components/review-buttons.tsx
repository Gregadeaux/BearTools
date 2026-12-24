"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { approveNote, signOut, withdrawApproval } from "../_actions";

export function SignOutButton() {
  return <Button onClick={() => signOut()}>Sign out</Button>;
}

/** Approve a draft, or take an approval back. `about` tells the buttons apart for screen readers. */
export function ReviewButton({
  id,
  seen,
  about,
  approved,
}: {
  id: string;
  seen: string;
  about: string;
  approved: boolean;
}) {
  const [error, setError] = useState<string | null>(null);

  async function press() {
    try {
      setError(await (approved ? withdrawApproval(id) : approveNote(id, seen)));
    } catch {
      setError("That did not work. Check your connection and try again.");
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        onClick={press}
        data-variant={approved ? undefined : "solid"}
        data-agent-confirm={approved ? undefined : "Approves this advice in your name"}
        aria-label={approved ? `Withdraw approval: ${about}` : `Approve: ${about}`}
      >
        {approved ? "Withdraw approval" : "Approve"}
      </Button>
      <p role="alert" className="text-sm text-destructive empty:hidden">
        {error}
      </p>
    </div>
  );
}
