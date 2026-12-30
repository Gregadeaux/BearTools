"use client";

import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { blockPrompt, type Wish } from "./prompt";

/** Hands over what a student pastes into Claude. `wish`: the card it is about, if there is one. */
export function CopyPrompt({ wish }: { wish?: Wish }) {
  const text = useRef<HTMLPreElement>(null);
  const [isShown, setShown] = useState(false);
  const [done, setDone] = useState("");
  const prompt = blockPrompt(wish);

  async function copy() {
    try {
      await navigator.clipboard.writeText(prompt);
      setDone("Copied. Paste it into Claude.");
    } catch {
      flushSync(() => setShown(true));
      if (text.current) getSelection()?.selectAllChildren(text.current);
      setDone("This browser won’t copy by itself. The prompt is selected, so copy it now.");
    }
  }

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Button data-variant="solid" data-start="" onClick={copy}>Copy the prompt</Button>
        <p role="status" className="min-w-0 flex-1 basis-44 text-[15px] empty:hidden">{done}</p>
      </div>
      <Collapsible
        open={isShown}
        onOpenChange={(open) => {
          setShown(open);
          setDone("");
        }}
      >
        <CollapsibleTrigger className="sw-plain min-h-10">
          {isShown ? "Hide the prompt" : "Show the prompt"}
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <pre
            ref={text}
            tabIndex={0}
            aria-label="The prompt for Claude"
            className="max-h-[40dvh] overflow-auto rounded-xl border-2 border-(--toolbox-ink) bg-(--toolbox-card) p-3 font-mono text-sm whitespace-pre-wrap"
          >
            {prompt}
          </pre>
        </CollapsiblePanel>
      </Collapsible>
    </div>
  );
}
