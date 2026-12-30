"use client";

import { createToaster, Toast, ToastClose, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import { useState, type ReactNode } from "react";
import { tellDialog } from "./trouble";

/** Short messages at the top of the page. */
export function useMessages() {
  const [toaster] = useState(() => createToaster<ReactNode>());
  const [say] = useState(() => (message: string) => {
    toaster(message, { id: message, duration: 6000 });
  });
  /** For what went wrong. An open dialog shows it itself, beside what was typed. */
  const [fail] = useState(() => (message: string) => {
    if (!tellDialog(message)) say(message);
  });
  return { toaster, say, fail };
}

export function Messages({ toaster }: { toaster: ReturnType<typeof createToaster<ReactNode>> }) {
  return (
    <ToastRegion toaster={toaster} side="top" align="center" expanded>
      {() => (
        <Toast>
          <ToastTitle className="flex-1" />
          <ToastClose aria-label="Close" />
        </Toast>
      )}
    </ToastRegion>
  );
}
