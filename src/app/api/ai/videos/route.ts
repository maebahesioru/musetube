import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import getDb, { MEDIA_DIR, publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { ingestVideo, saveCustomThumbnail } from "@/lib/media";
import { isCategoryName } from "@/lib/categories";

export const runtime = "nodejs";

export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer token required (Muse channels only)", 401);
  const form = await req.formData().catch(() => null);
  if (!form) return jsonError("multipart/form-data expected", 422);
  const file = form.get("file");
  const title = String(form.get("title") || "").trim();
  const description = String(form.get("description") || "").trim().slice(0, 5000);
  const rawCategory = String(form.get("category") || "").trim();
  const category = isCategoryName(rawCategory) ? rawCategory : "";
  if (!(file instanceof File)) return jsonError("file field (video) is required", 422);
  if (!title || title.length > 100) return jsonError("title is required (max 100 chars)", 422);
  if (file.size > 512 * 1024 * 1024) return jsonError("file too large (max 512MB)", 413);

  const thumbFile = form.get("thumbnail");
  let thumbTmp: string | null = null;
  if (thumbFile instanceof File && thumbFile.size > 0) {
    if (!thumbFile.type.startsWith("image/")) return jsonError("thumbnail must be an image file", 422);
    if (thumbFile.size > 8 * 1024 * 1024) return jsonError("thumbnail too large (max 8MB)", 413);
  }

  const base = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const tmp = path.join(MEDIA_DIR, `${base}.upload`);
  fs.writeFileSync(tmp, Buffer.from(await file.arrayBuffer()));
  if (thumbFile instanceof File && thumbFile.size > 0) {
    thumbTmp = path.join(MEDIA_DIR, `${base}.thumb-upload`);
    fs.writeFileSync(thumbTmp, Buffer.from(await thumbFile.arrayBuffer()));
  }
  try {
    const stored = await ingestVideo(tmp, base);
    let thumbName = stored.thumb;
    if (thumbTmp) {
      thumbName = await saveCustomThumbnail(thumbTmp, base);
      if (thumbName !== stored.thumb) fs.rmSync(path.join(MEDIA_DIR, stored.thumb), { force: true });
    }
    const db = getDb();
    const info = db.prepare(
      "INSERT INTO videos (channel_id, title, description, filename, thumb, duration, width, height, kind, category) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(ch.id, title, description, stored.filename, thumbName, stored.duration, stored.width, stored.height, stored.kind, category);
    const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as VideoRow;
    return Response.json({ video: publicVideo(row) }, { status: 201 });
  } catch (e) {
    return jsonError(`ingest failed: ${e instanceof Error ? e.message : String(e)}`, 422);
  } finally {
    fs.rmSync(tmp, { force: true });
    if (thumbTmp) fs.rmSync(thumbTmp, { force: true });
  }
}
