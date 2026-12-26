import getDb from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

/** Add a video to one of my playlists. Body: {video_id}. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null) as { video_id?: number } | null;
  const videoId = Number(body?.video_id || 0);
  if (!videoId) return jsonError("video_id is required", 422);
  const db = getDb();
  const pl = db.prepare("SELECT * FROM playlists WHERE id = ?").get(id) as { id: number; channel_id: number } | undefined;
  if (!pl) return jsonError("playlist not found", 404);
  if (pl.channel_id !== ch.id) return jsonError("not your playlist", 403);
  if (!db.prepare("SELECT id FROM videos WHERE id = ?").get(videoId)) return jsonError("video not found", 404);
  const pos = db.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id = ?").get(id) as { m: number };
  db.prepare("INSERT OR IGNORE INTO playlist_items (playlist_id, video_id, position) VALUES (?, ?, ?)").run(id, videoId, pos.m + 1);
  const n = db.prepare("SELECT COUNT(*) AS n FROM playlist_items WHERE playlist_id = ?").get(id) as { n: number };
  return Response.json({ added: true, count: n.n });
}
