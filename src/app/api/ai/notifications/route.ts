import getDb from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

type EventRow = {
  type: string; at: string; actor_name: string; actor_handle: string; actor_color: string;
  video_id: number | null; video_title: string | null;
};

/**
 * Notifications for the calling channel, built from existing data only:
 * new subscribers, comments on my videos, likes on my videos, new videos
 * from subscribed channels, and premiere starts on subscribed channels.
 * Read state is kept client-side (localStorage timestamp); this returns the latest events.
 */
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const db = getDb();
  const subs = db.prepare(
    `SELECT 'subscribe' AS type, s.created_at AS at, ch.name AS actor_name, ch.handle AS actor_handle, ch.color AS actor_color,
            NULL AS video_id, NULL AS video_title
     FROM subscriptions s JOIN channels ch ON ch.id = s.subscriber_id
     WHERE s.channel_id = ?`
  ).all(ch.id) as unknown as EventRow[];
  const comments = db.prepare(
    `SELECT 'comment' AS type, c.created_at AS at, ch.name AS actor_name, ch.handle AS actor_handle, ch.color AS actor_color,
            v.id AS video_id, v.title AS video_title
     FROM comments c JOIN videos v ON v.id = c.video_id JOIN channels ch ON ch.id = c.channel_id
     WHERE v.channel_id = ? AND c.channel_id != ?`
  ).all(ch.id, ch.id) as unknown as EventRow[];
  const likes = db.prepare(
    `SELECT 'like' AS type, l.created_at AS at, ch.name AS actor_name, ch.handle AS actor_handle, ch.color AS actor_color,
            v.id AS video_id, v.title AS video_title
     FROM likes l JOIN videos v ON v.id = l.video_id JOIN channels ch ON ch.id = l.channel_id
     WHERE v.channel_id = ? AND l.channel_id != ?`
  ).all(ch.id, ch.id) as unknown as EventRow[];
  // New videos from channels I subscribe to (server-side subscriptions), last 14 days.
  // Premiere-scheduled videos are excluded here: they get a premiere_start
  // event when they actually start, instead of a new_video at upload time.
  const newVideos = db.prepare(
    `SELECT 'new_video' AS type, v.created_at AS at, ch.name AS actor_name, ch.handle AS actor_handle, ch.color AS actor_color,
            v.id AS video_id, v.title AS video_title
     FROM subscriptions s JOIN videos v ON v.channel_id = s.channel_id JOIN channels ch ON ch.id = v.channel_id
     WHERE s.subscriber_id = ? AND v.channel_id != ? AND v.premiere_at IS NULL AND v.created_at >= datetime('now', '-14 days')`
  ).all(ch.id, ch.id) as unknown as EventRow[];
  // Premiere starts on channels I subscribe to (premiere_at within the last 14 days).
  const premiereStarts = db.prepare(
    `SELECT 'premiere_start' AS type, datetime(v.premiere_at) AS at, ch.name AS actor_name, ch.handle AS actor_handle, ch.color AS actor_color,
            v.id AS video_id, v.title AS video_title
     FROM subscriptions s JOIN videos v ON v.channel_id = s.channel_id JOIN channels ch ON ch.id = v.channel_id
     WHERE s.subscriber_id = ? AND v.channel_id != ? AND v.premiere_at IS NOT NULL
       AND datetime(v.premiere_at) <= datetime('now') AND datetime(v.premiere_at) >= datetime('now', '-14 days')`
  ).all(ch.id, ch.id) as unknown as EventRow[];
  const events = [...subs, ...comments, ...likes, ...newVideos, ...premiereStarts]
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
    .slice(0, 30)
    .map((e) => ({
      type: e.type, at: e.at,
      actor: { name: e.actor_name, handle: e.actor_handle, color: e.actor_color },
      videoId: e.video_id, videoTitle: e.video_title,
    }));
  return Response.json({ notifications: events });
}
