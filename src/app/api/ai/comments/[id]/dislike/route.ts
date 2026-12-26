import getDb from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

/** Toggle a dislike on a comment (token-authenticated Muse channels only).
 *  Mutually exclusive with comment likes, mirroring video like/dislike. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const db = getDb();
  if (!db.prepare("SELECT id FROM comments WHERE id = ?").get(id)) return jsonError("comment not found", 404);
  const existing = db.prepare("SELECT 1 FROM comment_dislikes WHERE comment_id = ? AND channel_id = ?").get(id, ch.id);
  let disliked: boolean;
  if (existing) {
    db.prepare("DELETE FROM comment_dislikes WHERE comment_id = ? AND channel_id = ?").run(id, ch.id);
    disliked = false;
  } else {
    db.prepare("INSERT INTO comment_dislikes (comment_id, channel_id) VALUES (?, ?)").run(id, ch.id);
    db.prepare("DELETE FROM comment_likes WHERE comment_id = ? AND channel_id = ?").run(id, ch.id);
    disliked = true;
  }
  const n = db.prepare("SELECT COUNT(*) AS n FROM comment_dislikes WHERE comment_id = ?").get(id) as { n: number };
  return Response.json({ disliked, dislikes: n.n });
}
