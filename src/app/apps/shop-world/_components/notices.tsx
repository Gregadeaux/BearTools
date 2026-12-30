"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import type { Notice } from "../_lib/types";

const STORE = "shop-world-seen-notices";
/** Notices are sent for two weeks, so older ones can be forgotten. */
const MOST = 100;
const THINGS = { piece: "card", reply: "reply", build: "robot" } as const;

/** Someone's words as a sentence, with a period only when they didn't end it themselves. */
const quote = (text: string) => (/[.!?…]$/.test(text) ? `“${text}”` : `“${text}”.`);

const keyOf = ({ kind, id, at }: Notice) => `${kind} ${id} ${at}`;

function readSeen(): string[] {
  try {
    const seen: unknown = JSON.parse(localStorage.getItem(STORE) ?? "[]");
    return Array.isArray(seen) ? seen.filter((one) => typeof one === "string") : [];
  } catch {
    return [];
  }
}

/** Tells you that a lead hid something of yours. One at a time, until you close it in this browser. */
export function Notices({ notices }: { notices: Notice[] }) {
  const [seen, setSeen] = useState(readSeen);
  const notice = notices.find((one) => !seen.includes(keyOf(one)));

  const dismiss = () => {
    if (!notice) return;
    const next = [...seen, keyOf(notice)].slice(-MOST);
    setSeen(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {
      // A private window can refuse. Then it comes back next time.
    }
  };

  return (
    <div role="status">
      {notice && (
        <div className="sw-notice">
          <p>
            A lead hid your {THINGS[notice.kind]}: {quote(notice.text)}
            {notice.why && ` They said: ${quote(notice.why)}`} Be kind.
          </p>
          <Button className="sw-plain" onClick={dismiss}>
            Got it
          </Button>
        </div>
      )}
    </div>
  );
}
