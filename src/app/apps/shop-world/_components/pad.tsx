"use client";

import {
  Dialog, DialogBackdrop, DialogClose, DialogContent, DialogDescription, DialogTitle,
} from "@ui-sdk/react/dialog";
import { Progress, ProgressIndicator, ProgressLabel, ProgressTrack } from "@ui-sdk/react/progress";
import { Button } from "@ui-sdk/react/button";
import { useRef, type FormEvent, type ReactNode } from "react";
import type { Piece } from "../_lib/types";
import { Trouble } from "./trouble";
import { useSending } from "./use-sending";

const FIELDS = ["input", "textarea", "select-trigger", "file-input-trigger", "radio"]
  .map((name) => `[data-slot="${name}"]`)
  .join();

/** The box every question is asked in. While there is something in it to lose, only its Close button closes it. */
export function Pad({
  title, size, keep = false, onClose, children,
}: {
  title: string;
  size?: "small" | "all";
  keep?: boolean;
  onClose(): void;
  children: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null);
  /** What the dialog is about, and not its Close button. `data-start` marks it when it isn't the first field. */
  const firstField = () =>
    box.current?.querySelector<HTMLElement>("[data-start]") ??
    box.current?.querySelector<HTMLElement>(FIELDS) ??
    box.current?.querySelector<HTMLElement>(":scope > :not(header) [data-slot='button']") ??
    null;
  return (
    <Dialog open dismissible={!keep} onOpenChange={(open) => !open && onClose()}>
      <DialogBackdrop />
      <DialogContent ref={box} className="sw-pad" data-size={size} initialFocus={size === "all" ? "content" : firstField}>
        <header>
          <DialogTitle>{title}</DialogTitle>
          <DialogClose className="sw-plain">Close</DialogClose>
        </header>
        {children}
      </DialogContent>
    </Dialog>
  );
}

/** Says which card a new one builds on. */
export const BuildsOn = ({ from }: { from: Piece | null }) =>
  from && <DialogDescription>Builds on “{from.title}”.</DialogDescription>;

/** Whether everything in the form is right. If not, it goes to the first thing that isn't. */
export function isRight(form: HTMLFormElement): boolean {
  const wrong = form.querySelector<HTMLElement>("[aria-invalid='true']");
  wrong?.focus();
  return !wrong;
}

/** Questions with one button. It sends once, and stays as it is with everything in it when that didn't work. */
export function PadForm({
  button, noValidate, onSend, children,
}: {
  button: string;
  noValidate?: boolean;
  /** Answers true when it worked. */
  onSend(): Promise<boolean>;
  children?: ReactNode;
}) {
  const { busy, send } = useSending();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRight(event.currentTarget)) void send(onSend);
  };
  return (
    <form onSubmit={submit} noValidate={noValidate}>
      {children}
      <Trouble busy={busy} />
      <Button type="submit" data-variant="solid" disabled={busy}>
        {button}
      </Button>
    </form>
  );
}

export function Sending({ part }: { part: number | null }) {
  if (part === null) return null;
  return (
    <Progress value={Math.round(part * 100)}>
      <ProgressLabel>Sending the picture</ProgressLabel>
      <ProgressTrack>
        <ProgressIndicator />
      </ProgressTrack>
    </Progress>
  );
}
