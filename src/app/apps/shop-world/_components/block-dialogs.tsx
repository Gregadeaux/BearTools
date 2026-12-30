"use client";

import { Button } from "@ui-sdk/react/button";
import { DialogDescription } from "@ui-sdk/react/dialog";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@ui-sdk/react/select";
import { useState } from "react";
import { BLOCKS, getBlock } from "../_lib/blocks";
import { LIMITS, readLink, type Piece } from "../_lib/types";
import { LinkField } from "./add-dialogs";
import { BlockPicture } from "./bench/block-picture";
import { CopyPrompt } from "./bench/copy-prompt";
import { BuildsOn, Pad, PadForm } from "./pad";
import { useTools } from "./shop-context";
import { TextField } from "./text-field";
import { Trouble } from "./trouble";
import { useAdd } from "./use-add";
import { useSending } from "./use-sending";

type Props = { piece: Piece; onClose(): void };

const PART = "text-[17px]! text-(--toolbox-ink)!";

/** From an idea to a block, all in one place: have Claude make it, put its link up, and for leads: connect it. */
export function BlockDialog({ piece, onClose }: Props) {
  const { me } = useTools();
  const { add } = useAdd(piece.areaId, piece, onClose);
  const [address, setAddress] = useState("");
  /** Null until someone types one. Until then it is the name of the card. */
  const [typed, setTyped] = useState<string | null>(null);
  const [tried, setTried] = useState(false);
  const [pick, setPick] = useState<string | null>(null);
  const isTyped = address !== "" || typed !== null;

  const save = async () => {
    setTried(true);
    const link = readLink(address);
    if (!link) return false;
    return add({ kind: link.kind, url: link.url, title: typed?.trim() || piece.title, body: "", color: 0 });
  };

  return (
    <Pad title="Add a block" size="small" keep={isTyped || pick !== null} onClose={onClose}>
      <BuildsOn from={piece} />
      <h3 className={PART}>Make it with Claude</h3>
      <p>
        A block is a small 3D model that snaps onto the robot. Paste this into Claude, with your idea already in it,
        and ask for changes until you like the model it makes.
      </p>
      <CopyPrompt wish={piece} />
      <h3 className={PART}>When you like the model</h3>
      <p>No hurry. You can close this and come back later.</p>
      <PadForm button="Put it up" noValidate onSend={save}>
        <LinkField label="Paste the link to what Claude made" tried={tried} value={address} onChange={setAddress} />
        <TextField label="Name it" most={LIMITS.title} value={typed ?? piece.title} onChange={setTyped} />
      </PadForm>
      <p>Next, a mentor adds it to the shelf in an update. Then anyone can snap it onto a robot.</p>
      {me.isLead && (
        <>
          <h3 className={`${PART} border-t-2 border-(--toolbox-ink)/15 pt-3`}>Already on the shelf?</h3>
          <Connect piece={piece} pick={pick} onPick={setPick} onDone={isTyped ? () => setPick(null) : onClose} />
        </>
      )}
    </Pad>
  );
}

/** Only the part for leads, from the card's menu. */
export function ConnectDialog({ piece, onClose }: Props) {
  const [pick, setPick] = useState<string | null>(null);
  return (
    <Pad title="Connect to a block" size="small" keep={pick !== null} onClose={onClose}>
      <DialogDescription>For “{piece.title}”.</DialogDescription>
      <Connect piece={piece} pick={pick} onPick={setPick} onDone={onClose} />
    </Pad>
  );
}

const SHELF = BLOCKS.map(({ id, name, group }) => ({ value: id as string, label: `${name} (${group})` }));

function Connect({
  piece, pick, onPick, onDone,
}: {
  piece: Piece;
  /** What was chosen and not saved yet. */
  pick: string | null;
  onPick(block: string): void;
  onDone(): void;
}) {
  const { actions } = useTools();
  const { busy, send } = useSending();
  const [tried, setTried] = useState(false);
  const now = getBlock(piece.block);

  const save = (block: string | null) =>
    send(async () => {
      if (await actions.setBlock(piece, block)) onDone();
      // The dialog can stay open for what else is in it.
      return false;
    });

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (pick) void save(pick);
        else setTried(true);
      }}
    >
      {piece.block ? (
        <div className="flex items-center gap-3">
          {now && (
            <BlockPicture
              id={now.id}
              lively={false}
              className="block h-[62px] w-[86px] flex-none rounded-[9px] border-2 border-(--toolbox-ink) bg-(--toolbox-card)"
            />
          )}
          <p className="min-w-0 flex-1">
            {now ? (
              <>This card shows the <b>{now.name}</b>.</>
            ) : (
              "This card names a block that isn’t on the shelf any more."
            )}
          </p>
          <Button disabled={busy} onClick={() => void save(null)}>Take it off</Button>
        </div>
      ) : (
        <p>The card then shows the block’s 3D model, and people can try it on the bench.</p>
      )}
      <Field invalid={tried && !pick ? true : undefined}>
        <FieldLabel>{piece.block ? "Change it to" : "Block"}</FieldLabel>
        <Select
          items={SHELF}
          placeholder="Pick a block"
          value={pick}
          onValueChange={(next) => {
            setTried(false);
            if (next) onPick(next);
          }}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SHELF.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {tried && !pick && <FieldError match>Pick a block first.</FieldError>}
      </Field>
      <Trouble busy={busy} />
      <Button type="submit" data-variant="solid" disabled={busy}>
        Connect it to this card
      </Button>
    </form>
  );
}
