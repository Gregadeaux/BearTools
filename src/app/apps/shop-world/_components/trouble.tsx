"use client";

import { useEffect, useRef, useState } from "react";

/** The open dialogs that show what went wrong themselves, the top one last. */
const shown: ((message: string) => void)[] = [];

/** Tells the open dialog what went wrong. False when there is none, and then it takes a message at the top of the page. */
export function tellDialog(message: string): boolean {
  shown.at(-1)?.(message);
  return shown.length > 0;
}

/** What went wrong, next to the button that was pressed. Gone as soon as you change something in the form. */
export function Trouble({ busy }: { busy?: boolean }) {
  const [problem, setProblem] = useState("");
  const line = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    shown.push(setProblem);
    const form = line.current?.closest("form");
    const forget = () => setProblem("");
    form?.addEventListener("input", forget);
    return () => {
      form?.removeEventListener("input", forget);
      shown.splice(shown.indexOf(setProblem), 1);
    };
  }, []);
  /** With two forms in one dialog, the answer goes to the one that asked. */
  useEffect(() => {
    if (busy) shown.push(...shown.splice(shown.indexOf(setProblem), 1));
  }, [busy]);
  return (
    <p ref={line} role="alert" className="sw-alert">
      {!busy && problem}
    </p>
  );
}
