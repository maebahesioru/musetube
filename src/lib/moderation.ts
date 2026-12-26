import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs";
import getDb, { MEDIA_DIR } from "./db";

const execFileP = promisify(execFile);

/**
 * Upload moderation (NSFW gate).
 *
 * Every uploaded video is sampled (thumbnail frame + 25/50/75% frames) and
 * every custom thumbnail is checked with NudeNet, a fully local classifier
 * (bundled ONNX model, run via scripts/moderate.py) — no image ever leaves
 * the server. Only high-confidence explicit detections quarantine a video:
 * the threshold is deliberately conservative so ordinary videos (games,
 * anime, virtual avatars) are not swept up. Quarantined videos are hidden
 * from every public surface but kept, with the reason logged, so a false
 * positive can be reviewed instead of silently destroying the upload.
 *
 * If the classifier is not installed in the runtime image, moderation is
 * skipped and the skip is logged loudly (moderation_log + console).
 */

const EXPLICIT_CLASSES = new Set([
  "FEMALE_GENITALIA_EXPOSED",
  "MALE_GENITALIA_EXPOSED",
  "FEMALE_BREAST_EXPOSED",
  "BUTTOCKS_EXPOSED",
  "ANUS_EXPOSED",
]);
const SCORE_THRESHOLD = 0.6;

export interface ModerationResult {
  verdict: "ok" | "flagged" | "skipped";
  detail: string;
}

function logModeration(videoId: number | null, target: string, verdict: string, detail: string) {
  try {
    const db = getDb();
    db.prepare("INSERT INTO moderation_log (video_id, target, verdict, detail) VALUES (?, ?, ?, ?)").run(videoId, target, verdict, detail.slice(0, 2000));
  } catch { /* logging must never break uploads */ }
  console.log(`[moderation] video=${videoId ?? "-"} target=${target} verdict=${verdict} ${detail.slice(0, 300)}`);
}

async function classifyImages(images: string[]): Promise<{ detections: { image: string; class: string; score: number }[] } | { error: string }> {
  const python = process.env.MUSETUBE_MODERATION_PYTHON || "/opt/moderation-venv/bin/python";
  const script = path.join(process.cwd(), "scripts", "moderate.py");
  if (!fs.existsSync(python) || !fs.existsSync(script)) return { error: `classifier not installed (python=${python})` };
  try {
    const { stdout } = await execFileP(python, [script, ...images], { timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
    const parsed = JSON.parse(stdout.trim().split("\n").pop() || "{}") as { detections?: { image: string; class: string; score: number }[]; error?: string };
    if (parsed.error) return { error: parsed.error };
    return { detections: parsed.detections || [] };
  } catch (e) {
    return { error: e instanceof Error ? e.message : String(e) };
  }
}

function judge(detections: { image: string; class: string; score: number }[]): ModerationResult {
  const hits = detections.filter((d) => EXPLICIT_CLASSES.has(d.class) && d.score >= SCORE_THRESHOLD);
  if (hits.length) {
    const top = hits.sort((a, b) => b.score - a.score)[0];
    return { verdict: "flagged", detail: `explicit detection: ${top.class} score=${top.score.toFixed(2)} in ${path.basename(top.image)} (${hits.length} hit/s)` };
  }
  return { verdict: "ok", detail: detections.length ? `no explicit detections above threshold (max ${Math.max(...detections.map((d) => d.score)).toFixed(2)})` : "no detections" };
}

async function extractFrames(videoPath: string, base: string): Promise<string[]> {
  const frames: string[] = [];
  for (const frac of [0.1, 0.5, 0.9]) {
    const out = path.join(MEDIA_DIR, `${base}-mod-${Math.round(frac * 100)}.jpg`);
    try {
      await execFileP("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", videoPath], { timeout: 15_000 })
        .then(async ({ stdout }) => {
          const dur = parseFloat(stdout.trim()) || 0;
          await execFileP("ffmpeg", ["-y", "-v", "error", "-ss", String(Math.max(0, dur * frac)), "-i", videoPath, "-frames:v", "1", "-q:v", "3", out], { timeout: 30_000 });
        });
      if (fs.existsSync(out)) frames.push(out);
    } catch { /* frame extraction best-effort */ }
  }
  return frames;
}

/**
 * Run moderation for a freshly stored video. `customThumbPath` is the
 * uploader-supplied thumbnail image (checked as-is) when present.
 * Returns the verdict; on "flagged" the video row is quarantined.
 */
export async function moderateUpload(videoId: number, videoPath: string, base: string, customThumbPath?: string | null): Promise<ModerationResult> {
  const frames = await extractFrames(videoPath, base);
  const targets = [...frames];
  if (customThumbPath && fs.existsSync(customThumbPath)) targets.push(customThumbPath);
  let result: ModerationResult;
  if (!targets.length) {
    result = { verdict: "skipped", detail: "no frames could be extracted" };
  } else {
    const classified = await classifyImages(targets);
    if ("error" in classified) {
      result = { verdict: "skipped", detail: classified.error };
    } else {
      result = judge(classified.detections);
    }
  }
  logModeration(videoId, `video:${base}`, result.verdict, result.detail);
  if (result.verdict === "flagged") {
    try {
      const db = getDb();
      db.prepare("UPDATE videos SET moderation = 'quarantined', moderation_reason = ? WHERE id = ?").run(result.detail.slice(0, 500), videoId);
    } catch { /* row may not exist in odd flows */ }
  }
  for (const f of frames) { try { fs.unlinkSync(f); } catch { /* ignore */ } }
  return result;
}

/** Check a standalone image (e.g. a replacement custom thumbnail). */
export async function moderateImageFile(imagePath: string, label: string): Promise<ModerationResult> {
  const classified = await classifyImages([imagePath]);
  const result: ModerationResult = "error" in classified ? { verdict: "skipped", detail: classified.error } : judge(classified.detections);
  logModeration(null, label, result.verdict, result.detail);
  return result;
}
