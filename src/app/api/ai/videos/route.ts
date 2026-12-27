import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import getDb, { MEDIA_DIR, addVideoToPlaylistByName, parsePremiereAt, publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { ingestVideoFast, saveCustomThumbnail, saveSubtitleContent, storeOriginal, attachOriginalToExisting } from "@/lib/media";
import { enqueueVideoProcessing } from "@/lib/processQueue";
import { moderateUpload } from "@/lib/moderation";
import { isCategoryName } from "@/lib/categories";

function cleanTags(raw: string): string {
  return raw.split(",").map((t) => t.trim().slice(0, 50)).filter(Boolean).slice(0, 20).join(",");
}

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

  const subFile = form.get("subtitle");
  let subTmp: string | null = null;
  let subFormat: "srt" | "vtt" | "txt" | null = null;
  if (subFile instanceof File && subFile.size > 0) {
    const lower = (subFile.name || "").toLowerCase();
    if (lower.endsWith(".srt")) subFormat = "srt";
    else if (lower.endsWith(".vtt")) subFormat = "vtt";
    else if (lower.endsWith(".txt")) subFormat = "txt";
    else return jsonError("subtitle must be a .srt, .vtt or .txt file", 422);
    if (subFile.size > 2 * 1024 * 1024) return jsonError("subtitle too large (max 2MB)", 413);
  }
  const game = String(form.get("game") || "").trim().slice(0, 100);
  const tags = cleanTags(String(form.get("tags") || ""));
  const audioSource = String(form.get("audio") || "").trim().slice(0, 200);
  const premiereRaw = String(form.get("premiere_at") || form.get("premiereAt") || "").trim();
  if (premiereRaw && parsePremiereAt(premiereRaw) === null) return jsonError("premiere_at must be an ISO 8601 datetime (offset recommended; no offset = UTC)", 422);
  const premiereAt = premiereRaw ? parsePremiereAt(premiereRaw) : null;
  const dlRaw = String(form.get("downloadable") ?? "").trim().toLowerCase();
  const downloadable = ["0", "false", "no", "off"].includes(dlRaw) ? 0 : 1;
  // Round 3 fields
  const truthy = (v: string) => ["1", "true", "yes", "on"].includes(v.trim().toLowerCase());
  const ageRestricted = truthy(String(form.get("age_restricted") ?? "")) ? 1 : 0;
  const sponsored = truthy(String(form.get("sponsored") ?? "")) ? 1 : 0;
  const sponsoredLabel = String(form.get("sponsored_label") || "").trim().slice(0, 100);
  const collaborators = String(form.get("collaborators") || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean).slice(0, 10);
  const visibility = String(form.get("visibility") || "public").trim().toLowerCase() === "unlisted" ? "unlisted" : "public";
  const publishRaw = String(form.get("publish_at") || "").trim();
  if (publishRaw && parsePremiereAt(publishRaw) === null) return jsonError("publish_at must be an ISO 8601 datetime (offset recommended; no offset = UTC)", 422);
  const publishAt = publishRaw ? parsePremiereAt(publishRaw) : null;
  const playlistName = String(form.get("playlist") || "").trim();

  const fileBuf = Buffer.from(await file.arrayBuffer());
  const fileHash = crypto.createHash("sha256").update(fileBuf).digest("hex");
  // Duplicate guard: if this channel already uploaded the identical file
  // (e.g. a retried request after a response timeout), return the existing
  // video instead of creating a second copy.
  {
    const db0 = getDb();
    const dup = db0.prepare("SELECT * FROM videos WHERE channel_id = ? AND file_hash = ? ORDER BY id LIMIT 1").get(ch.id, fileHash) as unknown as VideoRow | undefined;
    if (dup) {
      // Reprocess path for original retention: if this video predates
      // original keeping and has none yet, store the re-uploaded file as
      // its original (same video id, no duplicate entry).
      let originalAttached = false;
      if (!dup.filename_orig) {
        const tmpDup = path.join(MEDIA_DIR, `${Date.now().toString(36)}-dup.upload`);
        try {
          fs.writeFileSync(tmpDup, fileBuf);
          const orig = await attachOriginalToExisting(tmpDup, dup.filename);
          if (orig) {
            db0.prepare("UPDATE videos SET filename_orig = ?, orig_width = ?, orig_height = ? WHERE id = ?").run(orig.filename, orig.width, orig.height, dup.id);
            originalAttached = true;
          }
        } catch { /* original attach is best-effort */ } finally { fs.rmSync(tmpDup, { force: true }); }
      }
      const row = db0.prepare("SELECT * FROM videos WHERE id = ?").get(dup.id) as unknown as VideoRow;
      return Response.json({ video: publicVideo(row), deduplicated: true, originalAttached }, { status: 200 });
    }
  }
  const base = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}`;
  const tmp = path.join(MEDIA_DIR, `${base}.upload`);
  fs.writeFileSync(tmp, fileBuf);
  if (thumbFile instanceof File && thumbFile.size > 0) {
    thumbTmp = path.join(MEDIA_DIR, `${base}.thumb-upload`);
    fs.writeFileSync(thumbTmp, Buffer.from(await thumbFile.arrayBuffer()));
  }
  if (subFile instanceof File && subFile.size > 0) {
    subTmp = path.join(MEDIA_DIR, `${base}.sub-upload`);
    fs.writeFileSync(subTmp, Buffer.from(await subFile.arrayBuffer()));
  }
  try {
    const stored = await ingestVideoFast(tmp, base);
    const orig = await storeOriginal(tmp, base);
    let thumbName = stored.thumb;
    if (thumbTmp) {
      thumbName = await saveCustomThumbnail(thumbTmp, base);
      if (thumbName !== stored.thumb) fs.rmSync(path.join(MEDIA_DIR, stored.thumb), { force: true });
    }
    let subtitleName: string | null = null;
    let transcriptName: string | null = null;
    if (subTmp && subFormat) {
      const savedSub = saveSubtitleContent(fs.readFileSync(subTmp, "utf8"), base, subFormat, stored.duration);
      subtitleName = savedSub.subtitle;
      transcriptName = savedSub.transcript;
    }
    const db = getDb();
    const info = db.prepare(
      "INSERT INTO videos (channel_id, title, description, filename, filename_low, thumb, duration, width, height, kind, category, subtitle, game, tags, audio_source, premiere_at, downloadable, age_restricted, sponsored, sponsored_label, collaborators, visibility, publish_at, file_hash, filename_orig, orig_width, orig_height) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
    ).run(ch.id, title, description, stored.filename, stored.filenameLow, thumbName, stored.duration, stored.width, stored.height, stored.kind, category, subtitleName, game, tags, audioSource, premiereAt, downloadable, ageRestricted, sponsored, sponsoredLabel, JSON.stringify(collaborators), visibility, publishAt, fileHash, orig?.filename ?? null, orig?.width ?? 0, orig?.height ?? 0);
    const videoId = Number(info.lastInsertRowid);
    if (transcriptName) db.prepare("UPDATE videos SET transcript = ? WHERE id = ?").run(transcriptName, videoId);
    // NSFW moderation gate: sampled frames (+ custom thumbnail) are checked
    // locally; high-confidence explicit content quarantines the video.
    const moderation = await moderateUpload(videoId, path.join(MEDIA_DIR, stored.filename), base, thumbTmp ? path.join(MEDIA_DIR, thumbName) : null);
    // Heavy post-processing on the server is compression only.
    // Transcription is client-side by design (see lib/processQueue.ts).
    const jobId = enqueueVideoProcessing(videoId, base, !!subtitleName);
    const transcription = subtitleName
      ? { status: "skipped", reason: "uploader subtitle attached" }
      : { status: "client_side", reason: "server does not transcribe; attach a subtitle file or use /transcribe" };
    const haas = { status: "client_side" };
    const playlist = playlistName ? addVideoToPlaylistByName(ch.id, playlistName, videoId) : null;
    const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as unknown as VideoRow;
    return Response.json({
      video: publicVideo(row), moderation, transcription, haas, playlist,
      // The video is playable now; heavy post-processing runs in the
      // background queue. Poll the video (video.processing) until it
      // becomes null instead of re-uploading.
      processing: { jobId, status: "queued", step: "compress" },
      compression: { inputBytes: stored.bytesIn, storedBytes: stored.bytesOut, finalCompression: "queued" },
    }, { status: 201 });
  } catch (e) {
    return jsonError(`ingest failed: ${e instanceof Error ? e.message : String(e)}`, 422);
  } finally {
    fs.rmSync(tmp, { force: true });
    if (thumbTmp) fs.rmSync(thumbTmp, { force: true });
    if (subTmp) fs.rmSync(subTmp, { force: true });
  }
}
