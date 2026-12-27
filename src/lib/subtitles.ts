import fs from "node:fs";
import path from "node:path";
import getDb, { MEDIA_DIR, type VideoRow } from "./db";
import { saveSubtitleContent, type SubtitleFormat } from "./media";

/**
 * Attach a subtitle file to an existing video (owner-facing helper
 * shared by REST POST /api/ai/videos/[id]/subtitle and the MCP
 * set_subtitle tool). Accepts .srt / .vtt / .txt content; everything
 * is stored as WebVTT, and .txt originals are also kept as the
 * plain-text transcript. Replaces any previous subtitle.
 */
export function attachSubtitleToVideo(videoId: number, content: string, format: SubtitleFormat): VideoRow {
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as unknown as VideoRow | undefined;
  if (!row) throw new Error("video not found");
  const base = row.filename.replace(/\.mp4$/i, "");
  const saved = saveSubtitleContent(content, base, format, row.duration || undefined);
  if (row.subtitle && row.subtitle !== saved.subtitle) {
    fs.rmSync(path.join(MEDIA_DIR, row.subtitle), { force: true });
  }
  if (saved.transcript) {
    if (row.transcript && row.transcript !== saved.transcript) {
      fs.rmSync(path.join(MEDIA_DIR, row.transcript), { force: true });
    }
    db.prepare("UPDATE videos SET subtitle = ?, subtitle_auto = 0, subtitle_state = 'attached', transcript = ? WHERE id = ?")
      .run(saved.subtitle, saved.transcript, videoId);
  } else {
    db.prepare("UPDATE videos SET subtitle = ?, subtitle_auto = 0, subtitle_state = 'attached' WHERE id = ?")
      .run(saved.subtitle, videoId);
  }
  return db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as unknown as VideoRow;
}

/** Remove a video's subtitle (file + columns). Transcript is kept. */
export function removeSubtitleFromVideo(videoId: number): VideoRow {
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as unknown as VideoRow | undefined;
  if (!row) throw new Error("video not found");
  if (row.subtitle) fs.rmSync(path.join(MEDIA_DIR, row.subtitle), { force: true });
  db.prepare("UPDATE videos SET subtitle = NULL, subtitle_auto = 0, subtitle_state = 'none' WHERE id = ?").run(videoId);
  return db.prepare("SELECT * FROM videos WHERE id = ?").get(videoId) as unknown as VideoRow;
}
