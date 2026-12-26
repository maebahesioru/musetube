import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "@/lib/db";

export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  ".mp4": "video/mp4", ".webm": "video/webm", ".jpg": "image/jpeg", ".png": "image/png",
  ".vtt": "text/vtt; charset=utf-8",
};

export async function GET(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const name = path.basename((await params).name);
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) return new Response("not found", { status: 404 });
  const stat = fs.statSync(file);
  const type = TYPES[path.extname(name).toLowerCase()] || "application/octet-stream";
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
          "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Accept-Ranges": "bytes",
        },
      });
    }
  }
  return new Response(fs.createReadStream(file) as unknown as BodyInit, {
    headers: { "Content-Type": type, "Content-Length": String(stat.size), "Accept-Ranges": "bytes" },
  });
}
