import { mcpMetadata } from "@/lib/auth/connected-apps";

/** Claude asks here where to sign in for an MCP address. Public, and the same for everyone. */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/.well-known/oauth-protected-resource/[...path]">,
) {
  const metadata = await mcpMetadata(`/${(await params).path.join("/")}`);
  if (!metadata) return new Response("Nothing to connect here.\n", { status: 404 });
  return Response.json(metadata);
}
