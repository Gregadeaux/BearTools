"use client";

import { Button } from "@ui-sdk/react/button";
import { useState } from "react";
import { Pad } from "../pad";
import { CopyPrompt } from "./copy-prompt";

/** How a student's own 3D model becomes a block. On an idea, "Add a block" does the same with that idea filled in. */
export function MakeBlock({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button className={className} onClick={() => setOpen(true)}>Make a block</Button>
      {open && (
        <Pad title="Every block has the same shape" onClose={() => setOpen(false)}>
          <p>That is why they all snap together, so anyone can make one. No CAD needed.</p>
          <ol className="grid list-decimal gap-1 pl-5">
            <li>Paste this into Claude and describe your idea at the end.</li>
            <li>Play with the model Claude makes. Ask for changes until you like it.</li>
            <li>Open your idea, press “Block” and paste the model’s link there, so people can vote on it.</li>
            <li>A mentor looks it over and adds it to the shelf in the next update.</li>
          </ol>
          <CopyPrompt />
        </Pad>
      )}
    </>
  );
}
