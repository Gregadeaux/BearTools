"use client";

import { Button } from "@ui-sdk/react/button";
import { useEffect, useState } from "react";
import { settingsQuery, type Settings } from "../_lib/settings";

type Status = "idle" | "copied" | "address-bar";

const LABELS: Record<Status, string> = {
  idle: "Share",
  copied: "Link copied",
  "address-bar": "Link is in the address bar",
};

/** Puts the current settings in the address bar and copies that link. */
export function ShareButton({ settings }: { settings: Settings }) {
  const [status, setStatus] = useState<Status>("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timer = setTimeout(() => setStatus("idle"), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  async function share() {
    const url = new URL(window.location.href);
    url.search = settingsQuery(settings);
    window.history.replaceState(null, "", url);
    try {
      await navigator.clipboard.writeText(url.toString());
      setStatus("copied");
    } catch {
      // Clipboard access can be refused; the link is still there to copy by hand.
      setStatus("address-bar");
    }
  }

  return (
    <Button onClick={share} className="shrink-0">
      <span aria-live="polite">{LABELS[status]}</span>
    </Button>
  );
}
