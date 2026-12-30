import { useRef, useState } from "react";
import type { Piece } from "../_lib/types";
import { useTools, type NewPiece } from "./shop-context";
import { uploadPicture } from "./upload";

type Card = Omit<NewPiece, "areaId" | "from" | "picture">;

/** Hangs a new card up and goes to it. On trouble it says so and answers false, so the form stays as it was. */
export function useAdd(areaId: number, from: Piece | null, onDone: () => void) {
  const { actions, go, fail } = useTools();
  const [part, setPart] = useState<number | null>(null);
  /** A picture that already got through doesn't have to be sent again when the rest failed. */
  const sent = useRef<{ picture: Blob; file: string } | null>(null);

  async function upload(picture: Blob): Promise<string | null> {
    if (sent.current?.picture === picture) return sent.current.file;
    setPart(0);
    const answer = await uploadPicture(picture, setPart);
    setPart(null);
    if ("error" in answer) {
      fail(answer.error);
      return null;
    }
    sent.current = { picture, file: answer.file };
    return answer.file;
  }

  async function add(card: Card, picture?: Blob): Promise<boolean> {
    const file = picture ? await upload(picture) : null;
    if (picture && !file) return false;
    const piece = await actions.add({ ...card, areaId, from: from ? [from.id] : [], picture: file });
    if (!piece) return false;
    onDone();
    go({ kind: "idea", id: piece.id });
    return true;
  }

  return { add, part };
}
