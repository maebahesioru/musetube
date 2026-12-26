import getDb, { publicVideo, type VideoRow } from "@/lib/db";
import { jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  db.prepare("UPDATE videos SET views = views + 1 WHERE id = ?").run(id);
  return Response.json({ video: publicVideo({ ...row, views: row.views + 1 }) });
}
