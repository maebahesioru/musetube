import getDb, { publicVideo, type VideoRow } from "@/lib/db";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const u = new URL(req.url);
  const kind = u.searchParams.get("kind");
  const q = (u.searchParams.get("q") || "").trim();
  const channel = (u.searchParams.get("channel") || "").trim().toLowerCase();
  const limit = Math.min(60, Math.max(1, Number(u.searchParams.get("limit") || 24)));
  const db = getDb();
  let sql = "SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE 1=1";
  const args: unknown[] = [];
  if (kind === "video" || kind === "short") { sql += " AND v.kind = ?"; args.push(kind); }
  if (q) { sql += " AND (v.title LIKE ? OR v.description LIKE ?)"; args.push(`%${q}%`, `%${q}%`); }
  if (channel) { sql += " AND c.handle = ?"; args.push(channel); }
  sql += " ORDER BY v.id DESC LIMIT ?";
  args.push(limit * 4);
  const rows = db.prepare(sql).all(...(args as never[])) as unknown as VideoRow[];
  const visible = rows.filter((v) => (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  return Response.json({ videos: visible.slice(0, limit).map(publicVideo) });
}
