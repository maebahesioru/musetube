import getDb, { publicChannel, publicVideo, type ChannelRow, type VideoRow } from "@/lib/db";
export const runtime = "nodejs";

/** Public playlist detail (videos filtered to publicly visible ones). */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const pl = db.prepare("SELECT * FROM playlists WHERE id = ?").get(id) as { id: number; channel_id: number; title: string; created_at: string } | undefined;
  if (!pl) return Response.json({ error: "playlist not found" }, { status: 404 });
  const ch = db.prepare("SELECT * FROM channels WHERE id = ?").get(pl.channel_id) as unknown as ChannelRow | undefined;
  const items = db.prepare(
    "SELECT v.* FROM playlist_items pi JOIN videos v ON v.id = pi.video_id WHERE pi.playlist_id = ? ORDER BY pi.position, pi.rowid"
  ).all(id) as unknown as VideoRow[];
  const visible = items.filter((v) => (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  return Response.json({ playlist: { id: pl.id, title: pl.title, createdAt: pl.created_at, channel: ch ? publicChannel(ch) : null, videos: visible.map(publicVideo) } });
}
