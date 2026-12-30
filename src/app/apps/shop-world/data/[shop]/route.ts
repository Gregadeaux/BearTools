import { readId } from "../../_server/check";
import { loadShopData } from "../../_server/data";
import { findMe } from "../../_server/me";

/** Everything about one shop, as JSON. */
export async function GET(_request: Request, { params }: RouteContext<"/apps/shop-world/data/[shop]">) {
  const me = await findMe();
  if (!me) return new Response("Your account could not be checked.\n", { status: 401 });
  const id = readId((await params).shop);
  const data = id && (await loadShopData(id, me));
  if (!data) return new Response("There is no such shop.\n", { status: 404 });
  return Response.json(data, { headers: { "Cache-Control": "private, no-store" } });
}
