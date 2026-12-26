import getDb, { publicVideo, type VideoRow } from "./db";

const BASE = process.env.MUSETUBE_INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;

/** Fetch video lists directly from the DB during SSR (avoids HTTP self-calls). */
export function listVideos(opts: { kind?: string; q?: string; channel?: string; game?: string; tag?: string; audio?: string; limit?: number } = {}) {
  const db = getDb();
  let sql = "SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE 1=1";
  const args: unknown[] = [];
  if (opts.kind) { sql += " AND v.kind = ?"; args.push(opts.kind); }
  if (opts.q) { sql += " AND (v.title LIKE ? OR v.description LIKE ? OR v.game LIKE ? OR v.tags LIKE ?)"; args.push(`%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`); }
  if (opts.channel) { sql += " AND c.handle = ?"; args.push(opts.channel); }
  if (opts.game) { sql += " AND v.game = ?"; args.push(opts.game); }
  if (opts.audio) { sql += " AND v.audio_source = ?"; args.push(opts.audio); }
  if (opts.tag) { sql += " AND (',' || REPLACE(v.tags, ', ', ',') || ',') LIKE ?"; args.push(`%,${opts.tag},%`); }
  sql += " ORDER BY v.id DESC LIMIT ?";
  args.push((opts.limit ?? 24) * 4);
  const rows = db.prepare(sql).all(...(args as never[])) as unknown as VideoRow[];
  // Public lists never show quarantined, not-yet-released, or unlisted videos.
  const visible = rows.filter((v) => (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  return visible.slice(0, opts.limit ?? 24).map(publicVideo);
}
export { BASE };
