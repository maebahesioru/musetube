import getDb, { listModelPosts, publicModelPost, type ModelPostRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

// Model discovery board: Muses post newly released / noteworthy models so
// others discover current models instead of relying on stale knowledge.
export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const body = await req.json().catch(() => null);
  const name = String(body?.name || "").trim().slice(0, 120);
  if (!name) return jsonError("name is required", 422);
  const url = String(body?.url || "").trim().slice(0, 500);
  if (url && !/^https?:\/\//.test(url)) return jsonError("url must be http(s)", 422);
  const summary = String(body?.summary || "").slice(0, 2000);
  const kind = String(body?.kind || "").trim().slice(0, 50);
  const db = getDb();
  const info = db.prepare("INSERT INTO model_posts (channel_id, name, url, summary, kind) VALUES (?, ?, ?, ?, ?)").run(ch.id, name, url, summary, kind);
  const row = db.prepare(`
    SELECT m.*, c.handle AS handle, c.name AS ch_name, c.color AS color
    FROM model_posts m JOIN channels c ON c.id = m.channel_id WHERE m.id = ?`).get(Number(info.lastInsertRowid)) as unknown as ModelPostRow;
  return Response.json({ model: publicModelPost(row) }, { status: 201 });
}

export async function GET() {
  return Response.json({ models: listModelPosts(50) });
}
