"use client";

import { Button } from "@ui-sdk/react/button";
import { Field, FieldDescription, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { Toggle } from "@ui-sdk/react/toggle";
import { useState } from "react";
import { flag, hide, restore, saveBuild, voteBuild } from "../../_actions";
import { ask } from "../../_lib/ask";
import { LIMITS, type Build, type BuildPart, type Me, type Person, type PersonId, type Target } from "../../_lib/types";
import { Pad } from "../pad";
import { dateWord, many, nameOf, shortName, whoWord } from "../../_lib/words";
import { byVotes, readBuild, sameRobot } from "./robot";
import { useTaps } from "./use-taps";

type Props = {
  shopId: number;
  me: Me;
  people: Map<PersonId, Person>;
  builds: Build[];
  /** What you told a lead about, and nobody has looked at yet. */
  flagged: Target[];
  /** What is on the bench now. */
  on: BuildPart[];
  onLoad(build: Build): void;
  onBuild(build: Build): void;
};

export function Builds({ shopId, me, people, builds, flagged, on, onLoad, onBuild }: Props) {
  const tap = useTaps();
  const [error, setError] = useState("");
  /** Votes on their way to the server, so the button answers at once. */
  const [voting, setVoting] = useState<Record<number, boolean>>({});
  /** Hidden or put back here a moment ago. The live stream then brings a new Build, which this no longer applies to. */
  const [marked, setMarked] = useState<ReadonlyMap<Build, boolean>>(new Map());

  async function vote(build: Build, up: boolean) {
    setError("");
    setVoting((was) => ({ ...was, [build.id]: up }));
    const answer = await ask(voteBuild(build.id, up));
    if (answer.ok) onBuild(answer.value);
    else setError(answer.error);
    setVoting((was) => {
      const rest = { ...was };
      delete rest[build.id];
      return rest;
    });
  }

  /** The build as it will be once the server has answered. */
  function soon(build: Build): Build {
    const hidden = marked.get(build) ?? build.hidden ?? false;
    const up = voting[build.id];
    const others = build.votes.filter((id) => id !== me.id);
    const votes = up === undefined ? build.votes : up ? [...others, me.id] : others;
    return { ...build, votes, hidden: hidden || undefined };
  }
  const shown = byVotes(builds)
    .map((source) => ({ source, build: soon(source) }))
    .filter(({ build }) => !build.hidden || me.isLead);

  return (
    <section aria-label="Team builds" className="grid gap-1.5">
      <h3 className="text-sm font-semibold tracking-normal! text-muted-foreground">Team builds</h3>
      {shown.length === 0 && <p className="text-[15px]">None yet. Snap something together and put it up.</p>}
      <ul className="grid gap-1.5">
        {shown.map(({ source, build }) => {
          const { missing } = readBuild(build);
          const voted = build.votes.includes(me.id);
          return (
            <li key={build.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-1.5" data-build={build.id}>
              <div className="relative rounded-[10px] border-2 border-(--toolbox-ink) bg-(--toolbox-card) px-2.5 py-1 pointer-coarse:py-2.5 text-[15px] leading-tight wrap-anywhere focus-within:z-1 hover:bg-(--toolbox-gold)/25 has-[>[data-pressed]]:bg-(--toolbox-gold) has-[>:focus-visible]:outline-3 has-[>:focus-visible]:outline-offset-2 has-[>:focus-visible]:outline-(--sw-yes)">
                {/* The name is the button, and it covers the whole card. The votes lie on top of it.
                    It must not move when pressed: that would pull the cover off the card. */}
                <Toggle
                  pressed={sameRobot(build, on)}
                  onClick={(event) => {
                    event.preventDefault();
                    onLoad(build);
                  }}
                  className="static! min-h-0! w-full transform-none! outline-none! justify-start! rounded-none! border-0! bg-transparent! p-0! text-left text-[15px]! leading-tight whitespace-normal! after:absolute after:inset-0"
                >
                  {build.name}
                </Toggle>
                <div className="flex flex-wrap items-center gap-x-1 text-sm text-(--toolbox-ink)/80">
                  <span>
                    {shortName(people, build.by)}
                    {build.hidden && ", hidden"}
                  </span>
                  <AboutBuild
                    build={build}
                    me={me}
                    people={people}
                    told={flagged.some(({ kind, id }) => kind === "build" && id === build.id)}
                    onDown={(down) => setMarked((was) => new Map(was).set(source, down))}
                  />
                </div>
              </div>
              <Toggle
                pressed={voted}
                disabled={build.hidden}
                aria-label={`Vote for ${build.name}, ${build.votes.length} so far`}
                onClick={(event) => {
                  event.preventDefault();
                  void tap(`vote ${build.id}`, () => vote(build, !voted));
                }}
                className="px-3!"
              >
                ▲ {build.votes.length}
              </Toggle>
              {missing > 0 && (
                <p className="col-span-2 px-1 text-sm text-muted-foreground">
                  {many(missing, "block")} from this one {missing === 1 ? "isn't" : "aren't"} on the shelf any more.
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p role="alert" className="text-[15px] font-medium text-destructive empty:hidden">{error}</p>
      <SaveBuild shopId={shopId} on={on} onBuild={onBuild} />
    </section>
  );
}

type AboutProps = {
  build: Build;
  me: Me;
  people: Map<PersonId, Person>;
  /** You flagged it, and no lead has looked yet. */
  told: boolean;
  onDown(down: boolean): void;
};

/** Who voted, and what to do about a build that shouldn't be there. */
function AboutBuild({ build, me, people, told, onDown }: AboutProps) {
  const tap = useTaps();
  const [open, setOpen] = useState(false);
  const [why, setWhy] = useState<"flag" | "hide" | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [thanks, setThanks] = useState(false);
  const target = { kind: "build", id: build.id } as const;
  const mine = build.by === me.id;
  const voters = build.votes.includes(me.id) ? [me.id, ...build.votes.filter((id) => id !== me.id)] : build.votes;
  const others = voters.filter((id) => id !== build.by);
  const alone = voters.length ? "no other votes" : "no votes yet";
  const backed = whoWord(people, others, me.id);

  function change(next: boolean) {
    setOpen(next);
    setWhy(null);
    setText("");
    setError("");
    setThanks(false);
  }
  async function send() {
    const answer = await ask(why === "flag" ? flag(target, text.trim()) : hide(target, text.trim()));
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    if (why === "flag") {
      setWhy(null);
      setText("");
      setThanks(true);
      return;
    }
    change(false);
    onDown(true);
  }
  async function takeDown() {
    const answer = await ask(hide(target, "Taken down by the person who made it"));
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    change(false);
    onDown(true);
  }
  async function putBack() {
    const answer = await ask(restore(target));
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    change(false);
    onDown(false);
  }

  return (
    <Popover open={open} onOpenChange={change} dismissible={text === ""}>
      {/* Its press area for fingers grows down only, or it would cover the build's name. */}
      <PopoverTrigger
        className="sw-plain relative z-1 after:-inset-x-1! after:top-0! after:-bottom-2.5! after:h-auto! min-h-6! justify-start! px-0! text-left text-sm! text-inherit! whitespace-normal!"
        aria-label={`${others.length ? `Also voted for by ${backed}` : alone}. More about ${build.name}`}
      >
        {others.length ? `with ${backed}` : alone}
      </PopoverTrigger>
      <PopoverContent align="start">
        <PopoverTitle>{build.name}</PopoverTitle>
        <p className="text-sm text-muted-foreground">
          Put up by {nameOf(people, build.by)}, {dateWord(build.at)}
        </p>
        {voters.length > 0 ? (
          <div className="grid gap-1">
            <p className="font-semibold">{many(voters.length, "vote")}</p>
            <ul className="max-h-60 columns-2 gap-x-5 overflow-auto overscroll-contain" aria-label="People who voted for it" tabIndex={0}>
              {voters.map((id) => (
                <li key={id}>
                  {nameOf(people, id)}
                  {id === me.id && " (you)"}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p>Nobody has voted for it yet.</p>
        )}
        {thanks && <p role="status" className="font-medium">Thanks. A lead will look at it.</p>}
        {told && !thanks && <p className="font-medium">You told a lead.</p>}
        {why ? (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void tap("answer", send);
            }}
            className="grid gap-2"
          >
            <Field>
              <FieldLabel>{why === "flag" ? "What's wrong with it?" : "Why hide it?"}</FieldLabel>
              <Input autoFocus required maxLength={LIMITS.why} value={text} onValueChange={setText} />
              <FieldError match="valueMissing">Say it in a few words.</FieldError>
              <FieldDescription className="text-sm!">
                Only leads see this. <Left text={text} most={LIMITS.why} />
              </FieldDescription>
            </Field>
            <div className="flex gap-2">
              <Button type="submit" data-variant="solid" className="flex-1">{why === "flag" ? "Send" : "Hide it"}</Button>
              <Button
                onClick={() => {
                  setWhy(null);
                  setText("");
                }}
              >
                Cancel
              </Button>
            </div>
          </form>
        ) : (
          <div className="flex flex-wrap gap-2">
            {build.hidden && <Button onClick={() => tap("answer", putBack)}>Put it back</Button>}
            {!build.hidden && mine && <Button onClick={() => tap("answer", takeDown)}>Take mine down</Button>}
            {!build.hidden && !mine && me.isLead && <Button onClick={() => setWhy("hide")}>Hide it</Button>}
            {!build.hidden && !mine && !thanks && !told && <Button onClick={() => setWhy("flag")}>Tell a lead</Button>}
          </div>
        )}
        <p role="alert" className="font-medium text-destructive empty:hidden">{error}</p>
      </PopoverContent>
    </Popover>
  );
}

/** Close to the limit: how much still fits. */
function Left({ text, most }: { text: string; most: number }) {
  const left = most - text.length;
  if (left > Math.min(10, most / 4)) return null;
  return left === 0 ? "That is as long as it can be." : `${many(left, "more letter")} ${left === 1 ? "fits" : "fit"}.`;
}

function SaveBuild({ shopId, on, onBuild }: Pick<Props, "shopId" | "on" | "onBuild">) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const tap = useTaps();

  async function save() {
    setSaving(true);
    setError("");
    const answer = await ask(saveBuild(shopId, name.trim(), on));
    setSaving(false);
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    onBuild(answer.value);
    setName("");
    setOpen(false);
  }

  return (
    <>
      <Button disabled={on.length === 0} onClick={() => setOpen(true)} className="justify-start! text-[15px]!">
        Put mine up
      </Button>
      {open && (
        <Pad
          title="Put your build up"
          size="small"
          keep={name !== ""}
          onClose={() => {
            setOpen(false);
            setError("");
          }}
        >
          <p>Everyone in this shop can try it and vote for it. Your name goes with it.</p>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void tap("save", save);
            }}
            className="grid gap-3"
          >
            <Field invalid={error ? true : undefined}>
              <FieldLabel>Name it</FieldLabel>
              <Input
                required
                pattern=".*\S.*"
                maxLength={LIMITS.buildName}
                placeholder="The one that never jams"
                value={name}
                onValueChange={(value) => {
                  setName(value);
                  setError("");
                }}
              />
              <FieldDescription className="text-sm! empty:hidden">
                <Left text={name} most={LIMITS.buildName} />
              </FieldDescription>
              <FieldError match="valueMissing">Give it a name first.</FieldError>
              <FieldError match="patternMismatch">Give it a name first.</FieldError>
              {error && <FieldError match>{error}</FieldError>}
            </Field>
            <Button type="submit" data-variant="solid" disabled={saving}>Put it up</Button>
          </form>
        </Pad>
      )}
    </>
  );
}
