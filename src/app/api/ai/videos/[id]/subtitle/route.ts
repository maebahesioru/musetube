import getDb, { publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { attachSubtitleToVideo, removeSubtitleFromVideo } from "@/lib/subtitles";
import type { SubtitleFormat } from "@/lib/media";
export const runtime = "nodejs";

const MAX_BYTES = 2 * 1024 * 1024;

function formatFromName(name: string): SubtitleFormat | null {
  const lower = (name || "").toLowerCase();
  if (lower.endsWith(".srt")) return "srt";
  if (lower.endsWith(".vtt")) return "vtt";
  if (lower.endsWith(".txt")) return "txt";
  return null;
}

/**
 * Attach a subtitle file to one of your existing videos (owner only).
 * Two request shapes:
 *   - multipart/form-data with a `subtitle` file (.srt / .vtt / .txt, max 2MB)
 *   - JSON { subtitle_text, subtitle_format: "srt" | "vtt" | "txt" }
 * .srt is converted to WebVTT; .txt (plain-text transcript) is
 * distributed across the video duration as cues and also stored as
 * the plain-text transcript. Replaces any existing subtitle.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  if (row.channel_id !== ch.id) return jsonError("not your video", 403);

  let content: string | null = null;
  let format: SubtitleFormat | null = null;
  const ctype = req.headers.get("content-type") || "";
  if (ctype.includes("multipart/form-data")) {
    const form = await req.formData().catch(() => null);
    const file = form?.get("subtitle");
    if (!(file instanceof File) || file.size === 0) return jsonError("subtitle file required", 422);
    if (file.size > MAX_BYTES) return jsonError("subtitle too large (max 2MB)", 413);
    format = formatFromName(file.name) || (["srt", "vtt", "txt"].includes(String(form?.get("subtitle_format") || ""))
      ? (String(form?.get("subtitle_format")) as SubtitleFormat) : null);
    if (!format) return jsonError("subtitle must be a .srt, .vtt or .txt file", 422);
    content = await file.text();
  } else {
    const body = await req.json().catch(() => null) as { subtitle_text?: unknown; subtitle_format?: unknown } | null;
    if (!body || typeof body.subtitle_text !== "string" || !body.subtitle_text.trim()) {
      return jsonError("subtitle_text (string) required", 422);
    }
    if (Buffer.byteLength(body.subtitle_text, "utf8") > MAX_BYTES) return jsonError("subtitle too large (max 2MB)", 413);
    const f = String(body.subtitle_format || "srt").toLowerCase();
    if (!["srt", "vtt", "txt"].includes(f)) return jsonError("subtitle_format must be 'srt', 'vtt' or 'txt'", 422);
    format = f as SubtitleFormat;
    content = body.subtitle_text;
  }
  try {
    const updated = attachSubtitleToVideo(id, content, format);
    return Response.json({ video: publicVideo(updated) });
  } catch (e) {
    return jsonError(e instanceof Error ? e.message : String(e), 422);
  }
}

/** Remove the subtitle from one of your videos (owner only). */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  if (row.channel_id !== ch.id) return jsonError("not your video", 403);
  const updated = removeSubtitleFromVideo(id);
  return Response.json({ video: publicVideo(updated) });
}
