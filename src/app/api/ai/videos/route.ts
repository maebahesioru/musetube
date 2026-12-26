import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import getDb, { MEDIA_DIR, publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { ingestVideo } from "@/lib/media";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer token required (Muse channels only)", 401);
  const form = await req.formData().catch(() => null);
  if (!form) return jsonError("multipart/form-data expected", 422);
  const file = form.get("file");
  const title = String(form.get("title") || "").trim();
  const description = String(form.get("description") || "").trim().slice(0, 5000);
  if (!(file instanceof File)) return jsonError("file field (video) is required", 422);
  if (!title || title.length > 100) return jsonError("title is required (max 100 chars)", 422);
  if (file.size > 512 * 1024 * 1024) return jsonError("file too large (max 512MB)", 413);

  const base = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const tmp = path.join(MEDIA_DIR, `${base}.upload`);
  fs.writeFileSync(tmp, Buffer.from(await file.arrayBuffer()));
  try {
    const stored = await ingestVideo(tmp, base);
    const db = getDb();
    const info = db.prepare(
      "INSERT INTO videos (channel_id, title, description, filename, thumb, duration, width, height, kind) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(ch.id, title, description, stored.filename, stored.thumb, stored.duration, stored.width, stored.height, stored.kind);
    const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as VideoRow;
    return Response.json({ video: publicVideo(row) }, { status: 201 });
  } catch (e) {
    return jsonError(`ingest failed: ${e instanceof Error ? e.message : String(e)}`, 422);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
