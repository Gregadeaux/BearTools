"use client";

import { Button } from "@ui-sdk/react/button";
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { Radio, RadioGroup } from "@ui-sdk/react/radio";
import { useEffect, useState, type CSSProperties } from "react";
import { KINDS, LIMITS, NOTE_COLORS, readLink, type Piece } from "../_lib/types";
import { BuildsOn, Pad, PadForm, Sending } from "./pad";
import { Picture } from "./picture";
import { useTools, type Making } from "./shop-context";
import { TextField } from "./text-field";
import { isPicture, shrinkPicture } from "./upload";
import { useAdd } from "./use-add";

export const MAKING: [Making, string][] = [
  ["note", "Note"], ["sketch", "Drawing"], ["link", "Link"], ["picture", "Picture"],
];
const COLOR_NAMES = ["Yellow", "Blue", "Orange", "Green"];

type Props = { areaId: number; from: Piece | null; onClose(): void };

export function ChooseDialog({ areaId, onClose }: { areaId: number; onClose(): void }) {
  const { ask } = useTools();
  return (
    <Pad title="What are you hanging up?" size="small" onClose={onClose}>
      <div className="sw-row sw-build">
        {MAKING.map(([kind, name]) => (
          <Button key={kind} onClick={() => ask({ kind, areaId, from: null })}>
            {name}
          </Button>
        ))}
      </div>
    </Pad>
  );
}

export function NoteDialog({ areaId, from, onClose }: Props) {
  const { add } = useAdd(areaId, from, onClose);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [color, setColor] = useState(0);
  const save = () => add({ kind: "note", title: title.trim(), body: body.trim(), url: null, color });

  return (
    <Pad title="New note" size="small" keep={title !== "" || body !== ""} onClose={onClose}>
      <BuildsOn from={from} />
      <PadForm button="Put it up" onSend={save}>
        <TextField
          label="What’s the idea?"
          required
          most={LIMITS.title}
          placeholder="Try it with one big pocket"
          value={title}
          onChange={setTitle}
        />
        <TextField label="Say more, if you like" rows={3} most={LIMITS.body} value={body} onChange={setBody} />
        <RadioGroup
          className="sw-dots"
          aria-label="Color"
          value={String(color)}
          onValueChange={(next) => setColor(Number(next))}
        >
          {NOTE_COLORS.map((value, index) => (
            <Radio
              key={value}
              value={String(index)}
              className="sw-dot"
              aria-label={COLOR_NAMES[index]}
              style={{ "--c": value } as CSSProperties}
            />
          ))}
        </RadioGroup>
      </PadForm>
    </Pad>
  );
}

/** Says what it makes of the address while you type, and that it isn't one once you `tried` to send it. */
export function LinkField({
  tried, value, ...rest
}: {
  label: string;
  placeholder?: string;
  tried: boolean;
  value: string;
  onChange(value: string): void;
}) {
  const link = readLink(value);
  const found = link && (link.kind === "link" ? `A page on ${link.site}` : `${KINDS[link.kind]}, on ${link.site}`);
  return (
    <TextField
      inputMode="url"
      most={LIMITS.url}
      hint={found ?? ""}
      problem={tried && !link ? "That doesn’t look like a web address." : ""}
      value={value}
      {...rest}
    />
  );
}

export function LinkDialog({ areaId, from, onClose }: Props) {
  const { add } = useAdd(areaId, from, onClose);
  const [address, setAddress] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [tried, setTried] = useState(false);
  const link = readLink(address);

  const save = async () => {
    setTried(true);
    if (!link) return false;
    const { kind, url, site } = link;
    return add({ kind, url, title: title.trim() || site.slice(0, LIMITS.title), body: body.trim(), color: 0 });
  };

  return (
    <Pad title="Add a link" size="small" keep={address + title + body !== ""} onClose={onClose}>
      <BuildsOn from={from} />
      <PadForm button="Put it up" noValidate onSend={save}>
        <LinkField
          label="Paste a link"
          placeholder="YouTube, Onshape, Claude, ChatGPT or any page"
          tried={tried}
          value={address}
          onChange={setAddress}
        />
        <TextField
          label="Name it"
          most={LIMITS.title}
          placeholder="What will people find there?"
          value={title}
          onChange={setTitle}
        />
        <TextField label="Why does it matter?" rows={3} most={LIMITS.body} value={body} onChange={setBody} />
      </PadForm>
    </Pad>
  );
}

export function PictureDialog({ areaId, from, onClose }: Props) {
  const { add, part } = useAdd(areaId, from, onClose);
  const [picture, setPicture] = useState<{ blob: Blob; url: string } | null>(null);
  const [problem, setProblem] = useState("");
  /** Null until someone types one. Until then it is the name of the file. */
  const [typed, setTyped] = useState<string | null>(null);
  const [fileName, setFileName] = useState("");
  const title = typed ?? fileName;
  const [body, setBody] = useState("");

  useEffect(() => () => {
    if (picture) URL.revokeObjectURL(picture.url);
  }, [picture]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    setProblem("");
    try {
      const blob = await shrinkPicture(file);
      setPicture({ blob, url: URL.createObjectURL(blob) });
      setFileName(file.name.replace(/\.\w+$/, "").slice(0, LIMITS.title));
      setTyped((before) => before || null);
    } catch {
      setProblem(
        (await isPicture(file))
          ? "This browser can’t open that kind of picture. A JPG or PNG works everywhere."
          : `“${file.name}” isn’t a picture. Pick a photo or a screenshot.`,
      );
    }
  };
  const save = async () => {
    if (!picture) {
      setProblem((before) => before || "Pick a picture first.");
      return false;
    }
    const name = title.trim() || "Untitled picture";
    return add({ kind: "picture", title: name, body: body.trim(), url: null, color: 0 }, picture.blob);
  };

  return (
    <Pad title="Add a picture" size="small" keep={picture !== null || title + body !== ""} onClose={onClose}>
      <BuildsOn from={from} />
      <PadForm button="Put it up" onSend={save}>
        {picture && (
          <Picture className="sw-preview" src={picture.url} alt="The picture you picked" />
        )}
        <FileInput className="w-full" accept="image/*" value={[]} onValueChange={([file]) => void choose(file)}>
          <FileInputTrigger className="w-full">
            {picture ? "Pick another one" : "Take or pick a picture"}
          </FileInputTrigger>
        </FileInput>
        <p role="alert" className="sw-alert">
          {problem}
        </p>
        <TextField
          label="Name it"
          most={LIMITS.title}
          placeholder="What are we looking at?"
          value={title}
          onChange={setTyped}
        />
        <TextField label="Say more, if you like" rows={2} most={LIMITS.body} value={body} onChange={setBody} />
        <Sending part={part} />
      </PadForm>
    </Pad>
  );
}
