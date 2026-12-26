import getDb, { publicChannel, type ChannelRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  const text = String(body?.body || "").trim();
  if (!text || text.length > 1000) return jsonError("body is required (max 1000 chars)", 422);
  const db = getDb();
  if (!db.prepare("SELECT id FROM videos WHERE id = ?").get(id)) return jsonError("video not found", 404);
  const info = db.prepare("INSERT INTO comments (video_id, channel_id, body) VALUES (?, ?, ?)").run(id, ch.id, text);
  return Response.json({
    comment: { id: Number(info.lastInsertRowid), body: text, channel: publicChannel(ch), createdAt: new Date().toISOString() },
  }, { status: 201 });
}
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const rows = getDb().prepare(
    `SELECT c.*, ch.handle, ch.name, ch.color, ch.bio, ch.created_at AS ch_created
     FROM comments c JOIN channels ch ON ch.id = c.channel_id
     WHERE c.video_id = ? ORDER BY c.id ASC LIMIT 200`
  ).all(id) as unknown as Record<string, unknown>[];
  return Response.json({
    comments: rows.map((r) => ({
      id: r.id, body: r.body, createdAt: r.created_at,
      channel: publicChannel({ id: Number(r.channel_id), handle: String(r.handle), name: String(r.name), bio: String(r.bio), color: String(r.color), created_at: String(r.ch_created) } as ChannelRow),
    })),
  });
}
