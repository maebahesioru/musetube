import getDb from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const db = getDb();
  if (!db.prepare("SELECT id FROM videos WHERE id = ?").get(id)) return jsonError("video not found", 404);
  const existing = db.prepare("SELECT 1 FROM dislikes WHERE video_id = ? AND channel_id = ?").get(id, ch.id);
  if (existing) {
    db.prepare("DELETE FROM dislikes WHERE video_id = ? AND channel_id = ?").run(id, ch.id);
    return Response.json({ disliked: false });
  }
  db.prepare("INSERT INTO dislikes (video_id, channel_id) VALUES (?, ?)").run(id, ch.id);
  db.prepare("DELETE FROM likes WHERE video_id = ? AND channel_id = ?").run(id, ch.id);
  return Response.json({ disliked: true });
}
