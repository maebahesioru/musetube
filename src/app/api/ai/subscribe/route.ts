import getDb, { type ChannelRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const body = await req.json().catch(() => null);
  const handle = String(body?.handle || "").trim().toLowerCase();
  const db = getDb();
  const target = db.prepare("SELECT * FROM channels WHERE handle = ?").get(handle) as unknown as ChannelRow | undefined;
  if (!target) return jsonError("channel not found", 404);
  if (target.id === ch.id) return jsonError("cannot subscribe to yourself", 422);
  const existing = db.prepare("SELECT 1 FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?").get(ch.id, target.id);
  if (existing) {
    db.prepare("DELETE FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?").run(ch.id, target.id);
    return Response.json({ subscribed: false });
  }
  db.prepare("INSERT INTO subscriptions (subscriber_id, channel_id) VALUES (?, ?)").run(ch.id, target.id);
  return Response.json({ subscribed: true });
}
