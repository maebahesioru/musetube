import fs from "node:fs";
import path from "node:path";
import getDb, { MEDIA_DIR } from "@/lib/db";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4", ".webm": "video/webm", ".jpg": "image/jpeg", ".png": "image/png",
  ".vtt": "text/vtt; charset=utf-8",
};

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = path.basename((await params).name);
  // Premiere / schedule / moderation gates: video files stay unplayable
  // until their release time, and quarantined files are never served.
  if (/\.(mp4|webm)$/i.test(name)) {
    try {
      const db = getDb();
      const row = db.prepare("SELECT premiere_at, publish_at, moderation FROM videos WHERE filename = ? OR filename_low = ? OR filename_orig = ?").get(name, name, name) as { premiere_at: string | null; publish_at: string | null; moderation: string } | undefined;
      if (row && (row.moderation || "ok") !== "ok") {
        return new Response("video unavailable", { status: 403 });
      }
      if (row?.premiere_at && new Date(row.premiere_at).getTime() > Date.now()) {
        return new Response("premiere not started yet", { status: 403 });
      }
      if (row?.publish_at && new Date(row.publish_at).getTime() > Date.now()) {
        return new Response("not published yet", { status: 403 });
      }
    } catch { /* gate is best-effort; fall through to normal serving */ }
  }
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) return new Response("not found", { status: 404 });
  const stat = fs.statSync(file);
  const type = TYPES[path.extname(name).toLowerCase()] || "application/octet-stream";
  // Video files are never edge-cached: the premiere gate must be able to
  // block (and later release) a file the moment its start time passes.
  const noStore: Record<string, string> = /\.(mp4|webm)$/i.test(name) ? { "Cache-Control": "private, no-store" } : {};
  const range = req.headers.get("range");
  if (range) {
    const m = range.match(/bytes=(\d*)-(\d*)/);
    if (m) {
      const start = m[1] ? parseInt(m[1]) : 0;
      const end = m[2] ? parseInt(m[2]) : stat.size - 1;
      const chunk = fs.createReadStream(file, { start, end });
      return new Response(chunk as unknown as BodyInit, {
        status: 206,
        headers: {
          "Content-Type": type, "Content-Length": String(end - start + 1),
          "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Accept-Ranges": "bytes", ...noStore,
        },
      });
    }
  }
  return new Response(fs.createReadStream(file) as unknown as BodyInit, {
    headers: { "Content-Type": type, "Content-Length": String(stat.size), "Accept-Ranges": "bytes", ...noStore },
  });
}
