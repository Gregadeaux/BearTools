"use client";

import { Button } from "@ui-sdk/react/button";
import { useRef, useState } from "react";
import { Pad } from "../pad";
import { BLOCK_PROMPT } from "./prompt";

/** How a student's own 3D model becomes a block. */
export function MakeBlock({ className }: { className?: string }) {
  const text = useRef<HTMLPreElement>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(BLOCK_PROMPT);
      setDone("Copied. Paste it into Claude.");
    } catch {
      if (text.current) getSelection()?.selectAllChildren(text.current);
      setDone("Selected. Copy it now.");
    }
  }

  return (
    <>
      <Button className={className} onClick={() => setOpen(true)}>Make a block</Button>
      {open && (
        <Pad
          title="Every block has the same shape"
          onClose={() => {
            setOpen(false);
            setDone("");
          }}
        >
          <p>That is why they all snap together, so anyone can make one. No CAD needed.</p>
          <ol className="grid list-decimal gap-1 pl-5">
            <li>Paste this into Claude and describe your idea at the end.</li>
            <li>Play with the model Claude makes. Ask for changes until you like it.</li>
            <li>Put its link up as a card in your subsystem, so people can vote on it.</li>
            <li>A mentor looks it over and adds it to the shelf in the next update.</li>
          </ol>
          <pre
            ref={text}
            tabIndex={0}
            aria-label="The prompt for Claude"
            className="max-h-[40dvh] min-h-0 overflow-auto rounded-xl border-2 border-(--toolbox-ink) bg-(--toolbox-card) p-3 font-mono text-sm whitespace-pre-wrap"
          >
            {BLOCK_PROMPT}
          </pre>
          <div className="flex flex-wrap items-center gap-3">
            <Button data-variant="solid" onClick={copy}>Copy the prompt</Button>
            <p role="status" className="text-[15px]">{done}</p>
          </div>
        </Pad>
      )}
    </>
  );
}
