"use client";

import type { Piece } from "../_lib/types";
import { ChooseDialog, LinkDialog, NoteDialog, PictureDialog } from "./add-dialogs";
import { AllReplies, CarryDialog, EditCardDialog, WhyDialog } from "./card-dialogs";
import { BlockDialog, ConnectDialog } from "./block-dialogs";
import { DrawingPad } from "./drawing-pad";
import { ArchiveDialog, EditAreaDialog, EditShopDialog, NewAreaDialog, NewShopDialog } from "./lead-dialogs";
import { useShopNow, useTools, type Asked } from "./shop-context";
import { HUB } from "./spot";

/** The one question that is open, if any. */
export function Dialogs({ asked, onClose }: { asked: Asked; onClose(): void }) {
  const { data } = useShopNow();
  const { actions, go } = useTools();
  /** The card as it is now. Someone can change it while the dialog is open. */
  const newest = (piece: Piece) => data.pieces.find(({ id }) => id === piece.id) ?? piece;
  switch (asked.kind) {
    case "choose":
      return <ChooseDialog areaId={asked.areaId} onClose={onClose} />;
    case "note":
      return <NoteDialog areaId={asked.areaId} from={asked.from} onClose={onClose} />;
    case "link":
      return <LinkDialog areaId={asked.areaId} from={asked.from} onClose={onClose} />;
    case "picture":
      return <PictureDialog areaId={asked.areaId} from={asked.from} onClose={onClose} />;
    case "sketch":
      return <DrawingPad areaId={asked.areaId} from={asked.from} onClose={onClose} />;
    case "carry":
      return <CarryDialog piece={asked.piece} onClose={onClose} />;
    case "edit-card":
      return <EditCardDialog piece={asked.piece} onClose={onClose} />;
    case "block":
      return <BlockDialog piece={newest(asked.piece)} onClose={onClose} />;
    case "connect":
      return <ConnectDialog piece={newest(asked.piece)} onClose={onClose} />;
    case "flag":
    case "hide":
      return <WhyDialog kind={asked.kind} target={asked.target} what={asked.what} onClose={onClose} />;
    case "all-replies": {
      const piece = data.pieces.find(({ id }) => id === asked.pieceId);
      return piece ? <AllReplies piece={piece} onClose={onClose} /> : null;
    }
    case "new-shop":
      return (
        <NewShopDialog
          areaNames={data.areas.map(({ name }) => name)}
          addShop={actions.addShop}
          onMade={(id) => go(HUB, id)}
          onClose={onClose}
        />
      );
    case "edit-shop":
      return <EditShopDialog onClose={onClose} />;
    case "archive-shop":
      return <ArchiveDialog onClose={onClose} />;
    case "new-area":
      return <NewAreaDialog onClose={onClose} />;
    case "edit-area":
      return <EditAreaDialog area={asked.area} onClose={onClose} />;
    case "archive-area":
      return <ArchiveDialog area={asked.area} onClose={onClose} />;
  }
}
