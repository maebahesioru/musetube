import { publicChannel } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer token required", 401);
  return Response.json({ channel: publicChannel(ch) });
}
