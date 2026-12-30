import { getDb } from "@/lib/db/client";
import { shopWorldPictures } from "../_db/schema";
import { LIMITS } from "../_lib/types";
import { isFromHere, Sorry } from "../_server/check";
import { PICTURES } from "../_server/data";
import { enter, needRoomToday, needTurn } from "../_server/limits";
import { findMe } from "../_server/me";
import { cleanUp, readBody, removePicture, savePicture } from "../_server/pictures";
import { inTurn, logged, write } from "../_server/store";

/** Checking a picture takes some memory, so this many at a time on the whole server. */
const MOST_AT_ONCE = 4;

/** Takes one picture as the raw body. A card can use it afterwards by its file name. */
export async function POST(request: Request) {
  if (!(await isFromHere(request))) return Response.json({ error: "Send pictures from the Shop World page." }, { status: 403 });
  const me = await findMe();
  if (!me) return Response.json({ error: "Your account could not be checked. Try again." }, { status: 401 });
  let leave: (() => void) | null = null;
  try {
    needTurn("upload", me.id);
    await needRoomToday(await getDb(), "picture", me.id);
    leave = await enter("uploads", MOST_AT_ONCE, request.signal);
    if (!leave) throw new Sorry("Lots of pictures are coming in right now. Try again in a moment.");
    const { file, type, bytes } = await savePicture(await readBody(request, LIMITS.pictureBytes));
    try {
      await inTurn((db) =>
        write(db, [
          db.insert(shopWorldPictures).values({ file, type, bytes, createdBy: me.id }),
          logged(db, me, { action: "upload", kind: "picture", id: file, detail: { title: "a picture", type, bytes } }),
        ]),
      );
    } catch (error) {
      await removePicture(file);
      throw error;
    }
    await cleanUp(me).catch((error: unknown) => console.error("shop-world: clean-up failed", error));
    return Response.json({ file, url: PICTURES + file });
  } catch (error) {
    if (error instanceof Sorry) return Response.json({ error: error.message }, { status: 400 });
    console.error("shop-world: a picture could not be saved", error);
    return Response.json({ error: "That picture could not be saved. Try again." }, { status: 500 });
  } finally {
    leave?.();
  }
}
