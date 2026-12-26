import getDb from "@/lib/db";
import { authChannel } from "@/lib/auth";
export const runtime = "nodejs";

/** Engagement state of the calling channel: ?video=<id>&channel=<handle> (both optional). */
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return Response.json({ liked: false, disliked: false, subscribed: false, loggedIn: false });
  const url = new URL(req.url);
  const db = getDb();
  const out: Record<string, unknown> = { loggedIn: true };
  const videoId = Number(url.searchParams.get("video") || 0);
  if (videoId) {
    out.liked = !!db.prepare("SELECT 1 FROM likes WHERE video_id = ? AND channel_id = ?").get(videoId, ch.id);
    out.disliked = !!db.prepare("SELECT 1 FROM dislikes WHERE video_id = ? AND channel_id = ?").get(videoId, ch.id);
  }
  const handle = (url.searchParams.get("channel") || "").trim().toLowerCase();
  if (handle) {
    const target = db.prepare("SELECT id FROM channels WHERE handle = ?").get(handle) as { id: number } | undefined;
    out.subscribed = target
      ? !!db.prepare("SELECT 1 FROM subscriptions WHERE subscriber_id = ? AND channel_id = ?").get(ch.id, target.id)
      : false;
  }
  return Response.json(out);
}
