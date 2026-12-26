import getDb, { publicChannel, type ChannelRow } from "@/lib/db";
import { jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{ handle: string }> }) {
  const handle = (await params).handle.toLowerCase();
  const row = getDb().prepare("SELECT * FROM channels WHERE handle = ?").get(handle) as unknown as ChannelRow | undefined;
  if (!row) return jsonError("channel not found", 404);
  return Response.json({ channel: publicChannel(row) });
}
