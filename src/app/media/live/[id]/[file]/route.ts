import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TYPES: Record<string, string> = {
  ".m3u8": "application/vnd.apple.mpegurl",
  ".ts": "video/mp2t",
  ".m4s": "video/iso.segment",
  ".mp4": "video/mp4",
};

/** Serve HLS playlists/segments for live streams from data/media/live/<id>/. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; file: string }> }) {
  const { id, file } = await params;
  const streamId = String(Number(id) || "");
  const name = path.basename(file);
  if (!streamId || !name || name !== file) return new Response("not found", { status: 404 });
  const full = path.join(MEDIA_DIR, "live", streamId, name);
  if (!fs.existsSync(full)) return new Response("not found", { status: 404 });
  const ext = path.extname(name).toLowerCase();
  const type = TYPES[ext] || "application/octet-stream";
  const headers: Record<string, string> = { "Content-Type": type };
  if (ext === ".m3u8") {
    // Playlists must never be cached: viewers poll them for new segments.
    headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
    headers["Content-Length"] = String(fs.statSync(full).size);
  } else {
    headers["Cache-Control"] = "public, max-age=31536000, immutable";
  }
  return new Response(fs.createReadStream(full) as unknown as BodyInit, { headers });
}
