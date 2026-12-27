import { refusal } from "../../_lib/access";
import { callTool, ToolError, TOOLS } from "../../_lib/tools";

// A small MCP server over Streamable HTTP. It keeps no sessions: each POST is one JSON-RPC
// message and gets one JSON answer. Spec: https://modelcontextprotocol.io/specification
const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const INSTRUCTIONS =
  "Real vendor parts for FRC robots. Look a part up here before modelling it or quoting its dimensions. Use the mounting data to place parts. Advice marked draft has not been reviewed: say so when you rely on it.";

type Message = { jsonrpc?: string; id?: string | number; method?: string; params?: Record<string, unknown> };

const reply = (id: Message["id"], result: unknown) => Response.json({ jsonrpc: "2.0", id, result });
const failure = (id: Message["id"] | null, code: number, message: string, init: ResponseInit = {}) =>
  Response.json({ jsonrpc: "2.0", id: id ?? null, error: { code, message } }, init);

export async function POST(
  request: Request,
  { params }: RouteContext<"/apps/parts/mcp/[[...key]]">,
) {
  const { key } = await params;
  // More than one extra part can't be a key, so it is refused like a wrong one.
  const refused = await refusal(request, key?.join("/"));
  if (refused) return failure(null, -32001, refused.message, refused);

  let message: Message;
  try {
    message = await request.json();
  } catch {
    return failure(null, -32700, "The body is not JSON.", { status: 400 });
  }
  if (message?.jsonrpc !== "2.0" || typeof message.method !== "string") {
    return failure(null, -32600, "Expected one JSON-RPC 2.0 request.", { status: 400 });
  }
  if (message.id === undefined) return new Response(null, { status: 202 });

  switch (message.method) {
    case "initialize": {
      const asked = String(message.params?.protocolVersion);
      return reply(message.id, {
        protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[0],
        capabilities: { tools: {} },
        serverInfo: { name: "beartools-parts", title: "BearTools Parts Library", version: "0.1.0" },
        instructions: INSTRUCTIONS,
      });
    }
    case "ping":
      return reply(message.id, {});
    case "tools/list":
      return reply(message.id, { tools: TOOLS });
    case "tools/call": {
      const name = String(message.params?.name);
      const answer = (value: string, isError: boolean) =>
        reply(message.id, { content: [{ type: "text", text: value }], isError });
      try {
        const result = await callTool(request, name, message.params?.arguments);
        if (!result) return failure(message.id, -32602, `Unknown tool: ${name}`);
        return answer(JSON.stringify(result, null, 1), false);
      } catch (error) {
        if (error instanceof ToolError) return answer(error.message, true);
        console.error("parts: tool failed", error);
        return answer("The parts library could not be read. Tell the person; do not guess.", true);
      }
    }
    default:
      return failure(message.id, -32601, `Unknown method: ${message.method}`);
  }
}
