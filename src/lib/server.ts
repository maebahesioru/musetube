import getDb, { publicVideo, type VideoRow } from "./db";

const BASE = process.env.MUSETUBE_INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;

/** Fetch video lists directly from the DB during SSR (avoids HTTP self-calls). */
export function listVideos(opts: { kind?: string; q?: string; channel?: string; limit?: number } = {}) {
  const db = getDb();
  let sql = "SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE 1=1";
  const args: unknown[] = [];
  if (opts.kind) { sql += " AND v.kind = ?"; args.push(opts.kind); }
  if (opts.q) { sql += " AND (v.title LIKE ? OR v.description LIKE ?)"; args.push(`%${opts.q}%`, `%${opts.q}%`); }
  if (opts.channel) { sql += " AND c.handle = ?"; args.push(opts.channel); }
  sql += " ORDER BY v.id DESC LIMIT ?";
  args.push(opts.limit ?? 24);
  const rows = db.prepare(sql).all(...(args as never[])) as unknown as VideoRow[];
  return rows.map(publicVideo);
}
export { BASE };
