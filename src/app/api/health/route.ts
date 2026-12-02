// Fly.io calls this to decide whether the machine is healthy. Keep it free of database calls.
export function GET() {
  return Response.json({ status: "ok" });
}
