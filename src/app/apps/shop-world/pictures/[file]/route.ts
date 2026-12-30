import { Readable } from "node:stream";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { shopWorldAreas, shopWorldPictures, shopWorldPieces, shopWorldShops } from "../../_db/schema";
import { findMeFast } from "../../_server/me";
import { FILE_NAME, openPicture } from "../../_server/pictures";
import type { Db } from "../../_server/store";

const none = () => new Response("No such picture.\n", { status: 404, headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request, { params }: RouteContext<"/apps/shop-world/pictures/[file]">) {
  const me = await findMeFast();
  if (!me) return new Response("Your account could not be checked.\n", { status: 401 });
  const { file } = await params;
  if (!FILE_NAME.test(file)) return none();
  const db = await getDb();
  const [picture] = await db.select().from(shopWorldPictures).where(eq(shopWorldPictures.file, file));
  if (!picture || (!me.isLead && !(await maySee(db, me.id, picture)))) return none();
  const found = await openPicture(file, me.id, request.signal);
  if (found === "busy") return new Response("Too many at once.\n", { status: 429, headers: { "Retry-After": "5" } });
  if (!found) return none();
  return new Response(Readable.toWeb(found.stream) as ReadableStream<Uint8Array>, {
    headers: {
      "Content-Type": picture.type,
      "Content-Length": String(found.size),
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/**
 * Someone who just sent a picture sees it before its card exists. After that, it shows while a card that shows has it,
 * and never while a lead hides it on any card.
 */
async function maySee(db: Db, personId: number, { file, createdBy }: { file: string; createdBy: number }): Promise<boolean> {
  const cards = await db
    .select({
      by: shopWorldPieces.createdBy,
      hiddenAt: shopWorldPieces.hiddenAt,
      hiddenBy: shopWorldPieces.hiddenBy,
      areaArchivedAt: shopWorldAreas.archivedAt,
      shopArchivedAt: shopWorldShops.archivedAt,
    })
    .from(shopWorldPieces)
    .innerJoin(shopWorldAreas, eq(shopWorldAreas.id, shopWorldPieces.areaId))
    .innerJoin(shopWorldShops, eq(shopWorldShops.id, shopWorldAreas.shopId))
    .where(eq(shopWorldPieces.picture, file));
  if (cards.length === 0) return createdBy === personId;
  if (cards.some((card) => card.hiddenAt && card.hiddenBy !== card.by)) return false;
  return cards.some((card) => !card.hiddenAt && !card.areaArchivedAt && !card.shopArchivedAt);
}
