import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { Readable } from "node:stream";
import { isLinkValid } from "../../_lib/access";
import { cadPath, loadCatalog } from "../../_lib/catalog";

export async function GET(
  request: Request,
  { params }: RouteContext<"/apps/parts/files/[file]">,
) {
  const { file } = await params;
  if (!isLinkValid(file, new URL(request.url).searchParams)) {
    return new Response("This link has expired or is not valid. Ask for the part again.\n", {
      status: 403,
    });
  }

  // Only files the catalog lists, so a link can never reach anything else on the disk.
  const { parts } = await loadCatalog();
  const listed = parts.some((part) => part.files.some((entry) => entry.file === file));
  const found = listed
    ? await stat(/* turbopackIgnore: true */ cadPath(file)).catch(() => null)
    : null;
  if (!found) return new Response("No such file.\n", { status: 404 });

  const stream = createReadStream(/* turbopackIgnore: true */ cadPath(file));
  return new Response(Readable.toWeb(stream) as ReadableStream, {
    headers: {
      "Content-Type": "model/step",
      "Content-Length": String(found.size),
      "Content-Disposition": `attachment; filename="${file}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
