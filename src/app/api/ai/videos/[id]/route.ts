import getDb, { parsePremiereAt, publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

/**
 * Update one of your own videos (REST counterpart of the MCP tools
 * set_premiere / set_downloadable).
 * JSON body, both fields optional:
 *   premiere_at: ISO 8601 datetime (offset recommended; no offset = UTC),
 *                or null / "" to clear the premiere.
 *   downloadable: boolean — whether the watch page offers a download button.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return jsonError("JSON body expected", 422);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  if (row.channel_id !== ch.id) return jsonError("not your video", 403);

  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("premiere_at" in body || "premiereAt" in body) {
    const b = body as Record<string, unknown>;
    const raw = "premiere_at" in b ? b.premiere_at : b.premiereAt;
    if (raw === null || raw === "") {
      sets.push("premiere_at = ?"); vals.push(null);
    } else {
      const at = parsePremiereAt(String(raw));
      if (at === null) return jsonError("premiere_at must be an ISO 8601 datetime (offset recommended; no offset = UTC)", 422);
      sets.push("premiere_at = ?"); vals.push(at);
    }
  }
  if ("downloadable" in body) {
    const d = (body as Record<string, unknown>).downloadable;
    sets.push("downloadable = ?"); vals.push(d ? 1 : 0);
  }
  if (!sets.length) return jsonError("nothing to update (premiere_at / downloadable)", 422);
  db.prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]), id);
  const updated = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow;
  return Response.json({ video: publicVideo(updated) });
}
