import getDb, { publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

interface PlaylistRow { id: number; channel_id: number; title: string; created_at: string }

function playlistDetail(pl: PlaylistRow) {
  const db = getDb();
  const items = db.prepare(
    "SELECT v.* FROM playlist_items pi JOIN videos v ON v.id = pi.video_id WHERE pi.playlist_id = ? ORDER BY pi.position, pi.rowid"
  ).all(pl.id) as unknown as VideoRow[];
  const visible = items.filter((v) => (v.moderation || "ok") === "ok" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  return { id: pl.id, title: pl.title, channelId: pl.channel_id, createdAt: pl.created_at, videos: visible.map(publicVideo) };
}

/** List my playlists (with videos). */
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const db = getDb();
  const rows = db.prepare("SELECT * FROM playlists WHERE channel_id = ? ORDER BY id").all(ch.id) as unknown as PlaylistRow[];
  return Response.json({ playlists: rows.map(playlistDetail) });
}

/** Create a playlist. Body: {title, video_id?} — video_id is added immediately when given. */
export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const body = await req.json().catch(() => null) as { title?: string; video_id?: number } | null;
  const title = String(body?.title || "").trim().slice(0, 100);
  if (!title) return jsonError("title is required", 422);
  const db = getDb();
  const info = db.prepare("INSERT INTO playlists (channel_id, title) VALUES (?, ?)").run(ch.id, title);
  const pl = db.prepare("SELECT * FROM playlists WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as PlaylistRow;
  if (body?.video_id) {
    const pos = db.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id = ?").get(pl.id) as { m: number };
    db.prepare("INSERT OR IGNORE INTO playlist_items (playlist_id, video_id, position) VALUES (?, ?, ?)").run(pl.id, Number(body.video_id), pos.m + 1);
  }
  return Response.json({ playlist: playlistDetail(pl) }, { status: 201 });
}
