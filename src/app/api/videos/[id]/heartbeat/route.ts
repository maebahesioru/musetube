import getDb, { type StreamRow, type VideoRow } from "@/lib/db";
import { jsonError } from "@/lib/auth";
import { touchViewer, viewerCount } from "@/lib/viewers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live viewer heartbeat: the watch page posts a session id every ~10s while
 * a live video is open. Returns the current viewer count plus the video's
 * kind/stream status so the player can react when the stream ends.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const sessionId = String(body?.sessionId || "").slice(0, 64);
  let viewers = viewerCount(id);
  if (row.kind === "live" && sessionId) viewers = touchViewer(id, sessionId);
  let status: string | null = null;
  if (row.kind === "live") {
    const s = db.prepare("SELECT status FROM streams WHERE video_id = ?").get(id) as unknown as Pick<StreamRow, "status"> | undefined;
    status = s?.status ?? null;
  }
  return Response.json({ videoId: id, kind: row.kind, status, viewers });
}
