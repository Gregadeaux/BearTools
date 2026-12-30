"use client";

import { useEffect, useState } from "react";

/** The open dialogs that show what went wrong themselves, the top one last. */
const shown: ((message: string) => void)[] = [];

/** Tells the open dialog what went wrong. False when there is none, and then it takes a message at the top of the page. */
export function tellDialog(message: string): boolean {
  shown.at(-1)?.(message);
  return shown.length > 0;
}

/** What went wrong, next to the button that was pressed. */
export function Trouble({ busy }: { busy?: boolean }) {
  const [problem, setProblem] = useState("");
  useEffect(() => {
    shown.push(setProblem);
    return () => {
      shown.splice(shown.indexOf(setProblem), 1);
    };
  }, []);
  return (
    <p role="alert" className="sw-alert">
      {!busy && problem}
    </p>
  );
}
