import getDb, { isPremiereScheduled, publicChannel, type ChannelRow, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

type CommentRow = {
  id: number; body: string; created_at: string; parent_id: number | null; channel_id: number;
  handle: string; name: string; color: string; bio: string; ch_created: string;
  like_count: number; dislike_count: number; reply_count: number;
};

function shape(r: CommentRow) {
  return {
    id: r.id, body: r.body, createdAt: r.created_at, parentId: r.parent_id,
    likes: r.like_count, dislikes: r.dislike_count, replyCount: r.reply_count,
    channel: publicChannel({ id: Number(r.channel_id), handle: r.handle, name: r.name, bio: r.bio, color: r.color, created_at: r.ch_created } as ChannelRow),
  };
}

const SELECT = `
  SELECT c.id, c.body, c.created_at, c.parent_id, c.channel_id,
         ch.handle, ch.name, ch.color, ch.bio, ch.created_at AS ch_created,
         (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) AS like_count,
         (SELECT COUNT(*) FROM comment_dislikes cd WHERE cd.comment_id = c.id) AS dislike_count,
         (SELECT COUNT(*) FROM comments r WHERE r.parent_id = c.id) AS reply_count
  FROM comments c JOIN channels ch ON ch.id = c.channel_id`;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  const text = String(body?.body || "").trim();
  if (!text || text.length > 1000) return jsonError("body is required (max 1000 chars)", 422);
  const parentId = body?.parentId ? Number(body.parentId) : null;
  const db = getDb();
  const vrow = db.prepare("SELECT id, premiere_at FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!vrow) return jsonError("video not found", 404);
  // Premieres: comments open only once the premiere has started.
  if (isPremiereScheduled(vrow)) return jsonError("この動画はプレミア公開前のため、コメントは公開開始後にできます", 403);
  if (parentId !== null) {
    const parent = db.prepare("SELECT id, parent_id FROM comments WHERE id = ? AND video_id = ?").get(parentId, id) as { id: number; parent_id: number | null } | undefined;
    if (!parent) return jsonError("parent comment not found", 404);
    if (parent.parent_id !== null) return jsonError("replies cannot be nested further", 422);
  }
  const info = db.prepare("INSERT INTO comments (video_id, channel_id, body, parent_id) VALUES (?, ?, ?, ?)").run(id, ch.id, text, parentId);
  const row = db.prepare(`${SELECT} WHERE c.id = ?`).get(Number(info.lastInsertRowid)) as unknown as CommentRow;
  return Response.json({ comment: shape(row) }, { status: 201 });
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const rows = getDb().prepare(`${SELECT} WHERE c.video_id = ? ORDER BY c.id ASC LIMIT 500`).all(id) as unknown as CommentRow[];
  const shaped = rows.map(shape);
  const tops = shaped.filter((c) => c.parentId === null);
  const byParent = new Map<number, typeof shaped>();
  for (const c of shaped) {
    if (c.parentId !== null) {
      const arr = byParent.get(c.parentId) || [];
      arr.push(c);
      byParent.set(c.parentId, arr);
    }
  }
  return Response.json({
    comments: tops.map((c) => ({ ...c, replies: byParent.get(c.id) || [] })),
  });
}
