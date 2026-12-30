"use client";

import { Button } from "@ui-sdk/react/button";
import {
  Dialog, DialogBackdrop, DialogClose, DialogContent, DialogTitle, DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@ui-sdk/react/select";
import { useRouter } from "next/navigation";
import { useState, useSyncExternalStore, useTransition, type FormEvent, type ReactNode } from "react";
import { finishFlag, hide, hideAllBy, restore, restoreAllBy, unarchive } from "../_actions";
import { LIMITS, type Result } from "../_lib/types";
import type { ThingKind } from "../_server/activity";

const HERE = "/apps/shop-world/activity";
type Target = { kind: ThingKind; id: number };

const never = () => () => {};
const clock = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" });

/** In the time zone of whoever reads it, which the server doesn't know. */
export function When({ at }: { at: number }) {
  const text = useSyncExternalStore(never, () => clock.format(at), () => "");
  return <time dateTime={new Date(at).toISOString()}>{text}</time>;
}

type Choice = { value: string; label: string };

/** Changes one part of the address, which loads the page again with that filter. */
function Filter({ label, name, value, items, others }: {
  label: string; name: string; value: string; items: Choice[]; others: Record<string, string>;
}) {
  const router = useRouter();
  return (
    <Field className="min-w-0 flex-1 sm:max-w-64">
      <FieldLabel className="text-sm">{label}</FieldLabel>
      <Select
        items={items}
        value={value}
        onValueChange={(next) => router.push(`${HERE}?${new URLSearchParams({ ...others, [name]: String(next) })}#log`)}
      >
        <SelectTrigger className="w-full text-sm">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem className="text-sm" key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function Filters({ person, deed, people, deeds }: {
  person: string; deed: string; people: Choice[]; deeds: Choice[];
}) {
  return (
    <div className="flex flex-wrap gap-4">
      <Filter label="Who" name="person" value={person} items={people} others={{ deed }} />
      <Filter label="What they did" name="deed" value={deed} items={deeds} others={{ person }} />
    </div>
  );
}

/** Runs one action, then loads the page again. */
function useAct() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isBusy, startTransition] = useTransition();
  const act = (run: () => Promise<Result<unknown>>, done?: () => void) =>
    startTransition(async () => {
      try {
        const result = await run();
        setError(result.ok ? null : result.error);
        if (!result.ok) return;
        done?.();
        router.refresh();
      } catch {
        setError("That did not work. Check your connection and try again.");
      }
    });
  return { act, error, isBusy };
}

const Problem = ({ children }: { children: string | null }) => (
  <p role="alert" className="text-sm text-destructive empty:hidden">
    {children}
  </p>
);

/** Hides something from everyone but leads, or puts it back. `about` tells the buttons apart for screen readers. */
export function HideOrRestore({ target, about, isHidden }: { target: Target; about: string; isHidden: boolean }) {
  const { act, error, isBusy } = useAct();
  const { kind, id } = target;
  if (isHidden)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button
          className="text-sm"
          disabled={isBusy}
          aria-label={`Put back: ${about}`}
          onClick={() => act(() => (kind === "shop" || kind === "area" ? unarchive({ kind, id }) : restore({ kind, id })))}
        >
          Put back
        </Button>
        <Problem>{error}</Problem>
      </div>
    );
  if (kind === "shop" || kind === "area") return null;
  return <HideDialog target={{ kind, id }} about={about} />;
}

const HideDialog = ({ target, about }: { target: Parameters<typeof hide>[0]; about: string }) => (
  <AskWhy open="Hide" openLabel={`Hide: ${about}`} title="Hide this?" button="Hide it" run={(why) => hide(target, why)}>
    <p className="text-sm break-words">{about}</p>
    <p className="text-sm text-muted-foreground">Only leads will see it. You can put it back at any time.</p>
  </AskWhy>
);

/** A button that asks if they are sure, and why, before it runs. */
function AskWhy({ open, openLabel, title, button, run, children }: {
  open: string; openLabel?: string; title: string; button: string;
  run: (why: string) => Promise<Result<unknown>>; children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const { act, error, isBusy } = useAct();

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const why = String(new FormData(event.currentTarget).get("why") ?? "");
    act(() => run(why), () => setIsOpen(false));
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger className="text-sm" aria-label={openLabel}>{open}</DialogTrigger>
      <DialogBackdrop />
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <form onSubmit={submit} className="flex flex-col gap-4">
          {children}
          <Field name="why">
            <FieldLabel className="text-sm">Why?</FieldLabel>
            <Input className="text-sm" maxLength={LIMITS.why} autoComplete="off" />
            <FieldDescription className="text-sm">Optional. Other leads can read it here.</FieldDescription>
          </Field>
          <Problem>{error}</Problem>
          <div className="flex justify-end gap-2">
            <DialogClose className="text-sm">Cancel</DialogClose>
            <Button type="submit" className="text-sm" data-variant="solid" disabled={isBusy}>
              {button}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

const things = (count: number) => (count === 1 ? "1 thing" : `${count} things`);

/** Hides everything one person posted, since some moment or ever. `when` ends the sentence "that Maya posted". */
export function HideAll({ personId, name, since, when, count }: {
  personId: number; name: string; since: number | null; when: string; count: number;
}) {
  return (
    <AskWhy
      open={`Everything ${when} (${count})`}
      title={`Hide ${things(count)}?`}
      button={`Hide ${things(count)}`}
      run={(why) => hideAllBy(personId, since, why)}
    >
      <p className="text-sm break-words">
        This hides every card, reply and build that {name} posted {when}. Only leads will see them.
      </p>
      <p className="text-sm text-muted-foreground">You can put them all back here at any time.</p>
    </AskWhy>
  );
}

export function RestoreAll({ personId, sweepId, count }: { personId: number; sweepId: number; count: number }) {
  const { act, error, isBusy } = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className="text-sm" disabled={isBusy} onClick={() => act(() => restoreAllBy(personId, sweepId))}>
        Put back {things(count)}
      </Button>
      <Problem>{error}</Problem>
    </div>
  );
}

export function FinishFlag({ id, about }: { id: number; about: string }) {
  const { act, error, isBusy } = useAct();
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button className="text-sm" disabled={isBusy} aria-label={`It’s fine: ${about}`} onClick={() => act(() => finishFlag(id))}>
        It’s fine
      </Button>
      <Problem>{error}</Problem>
    </div>
  );
}
