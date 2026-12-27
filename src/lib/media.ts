import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs";
import { MEDIA_DIR } from "./db";
import { bgWrap, FFMPEG_THREADS } from "./bg";

const run = promisify(execFile);

/**
 * Run ffmpeg with the encode thread cap (see lib/bg.ts). Background work
 * (bg=true) additionally runs niced so it can never starve the origin.
 */
async function runFfmpeg(args: string[], bg: boolean) {
  const opts = { maxBuffer: 1024 * 1024 * 64 };
  if (bg) {
    const [cmd, wrapped] = bgWrap("ffmpeg", args);
    return run(cmd, wrapped, opts);
  }
  return run("ffmpeg", args, opts);
}

export interface ProbeResult {
  duration: number; width: number; height: number; hasVideo: boolean;
  vcodec: string; acodec: string;
}

export async function probe(file: string): Promise<ProbeResult> {
  const { stdout } = await run("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-show_entries", "stream=codec_type,codec_name,width,height",
    "-of", "json", file,
  ]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s: { codec_type: string }) => s.codec_type === "video");
  const a = (j.streams || []).find((s: { codec_type: string }) => s.codec_type === "audio");
  return {
    duration: parseFloat(j.format?.duration || "0"),
    width: v?.width || 0,
    height: v?.height || 0,
    hasVideo: !!v,
    vcodec: v?.codec_name || "",
    acodec: a?.codec_name || "",
  };
}

/** Compression-first transcode: 720p cap, H.264 CRF 28, preset fast
 *  (the server CPU is thin, so this runs in the background queue for
 *  uploads; see lib/processQueue.ts). */
async function transcodeCompressed(src: string, dest: string) {
  await runFfmpeg([
    "-y", "-i", src,
    "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    "-c:v", "libx264", "-preset", "fast", "-crf", "28", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart",
    "-threads", String(FFMPEG_THREADS),
    dest,
  ], true);
}

const mp4Compatible = (m: ProbeResult) =>
  m.vcodec === "h264" && (m.acodec === "aac" || m.acodec === "mp3" || m.acodec === "");

/** 480p variant for the player's quality selector (only when tall enough).
 *  The variant only earns its storage when it is strictly smaller than the
 *  main file: for already-efficient sources (stream-copy remuxes, low-motion
 *  content) a fresh CRF encode at 480p can land at or above the main size,
 *  so the result is size-checked and discarded when it does not shrink. */
async function makeLowVariant(base: string, height: number): Promise<string | null> {
  if (height < 720) return null;
  const lowName = `${base}-480.mp4`;
  const lowPath = path.join(MEDIA_DIR, lowName);
  const mainPath = path.join(MEDIA_DIR, `${base}.mp4`);
  try {
    await runFfmpeg([
      "-y", "-i", mainPath,
      "-vf", "scale='min(854,iw)':'min(480,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v", "libx264", "-preset", "fast", "-crf", "32", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "64k", "-movflags", "+faststart",
      "-threads", String(FFMPEG_THREADS),
      lowPath,
    ], true);
    if (!fs.existsSync(lowPath)) return null;
    // No-growth guard: never keep a 480p that is not smaller than the main.
    if (fs.statSync(lowPath).size >= fs.statSync(mainPath).size) {
      fs.rmSync(lowPath, { force: true });
      return null;
    }
    return lowName;
  } catch { return null; }
}

async function makeThumb(base: string, srcPath: string, duration: number): Promise<string> {
  const thumbName = `${base}.jpg`;
  const at = Math.min(1, Math.max(0.1, duration / 4));
  await run("ffmpeg", [
    "-y", "-ss", String(at), "-i", srcPath, "-frames:v", "1",
    "-vf", "scale=640:-2", path.join(MEDIA_DIR, thumbName),
  ]);
  if (!fs.existsSync(path.join(MEDIA_DIR, thumbName))) throw new Error("thumbnail generation failed");
  return thumbName;
}

/**
 * Full synchronous ingest (compression included). Used where no request is
 * waiting on it (live-stream archive finalization). Upload routes use
 * ingestVideoFast + the background queue instead.
 */
export async function ingestVideo(inputPath: string, base: string) {
  const meta = await probe(inputPath);
  if (!meta.hasVideo) throw new Error("no video stream found");
  const bytesIn = fs.statSync(inputPath).size;
  const outName = `${base}.mp4`;
  const outPath = path.join(MEDIA_DIR, outName);
  await transcodeCompressed(inputPath, outPath);
  // No-growth guard: keep whichever is smaller, transcode or (when the
  // source is already H.264/AAC) a lossless stream-copy remux.
  if (fs.statSync(outPath).size >= bytesIn && mp4Compatible(meta)) {
    const remuxPath = path.join(MEDIA_DIR, `${base}.remux.mp4`);
    try {
      await run("ffmpeg", ["-y", "-i", inputPath, "-c", "copy", "-movflags", "+faststart", remuxPath],
        { maxBuffer: 1024 * 1024 * 64 });
      if (fs.existsSync(remuxPath) && fs.statSync(remuxPath).size < fs.statSync(outPath).size) {
        fs.renameSync(remuxPath, outPath);
      } else {
        fs.rmSync(remuxPath, { force: true });
      }
    } catch { /* keep the transcode */ }
  }
  const bytesOut = fs.statSync(outPath).size;
  const finalMeta = await probe(outPath);
  const filenameLow = await makeLowVariant(base, finalMeta.height);
  const thumbName = await makeThumb(base, outPath, finalMeta.duration);
  const kind = finalMeta.height > finalMeta.width ? "short" : "video";
  return { filename: outName, filenameLow, thumb: thumbName, ...finalMeta, kind, bytesIn, bytesOut };
}

/**
 * Fast upload-path ingest: make the video playable immediately with the
 * cheapest possible work — a stream-copy remux when the source is already
 * MP4-compatible, otherwise a veryfast transcode — and leave the real
 * compression to the background queue (compressVideoFile). CPU on both the
 * Muse side and the server side is thin; the upload response must not wait
 * for a full transcode.
 */
export async function ingestVideoFast(inputPath: string, base: string) {
  const meta = await probe(inputPath);
  if (!meta.hasVideo) throw new Error("no video stream found");
  const bytesIn = fs.statSync(inputPath).size;
  const outName = `${base}.mp4`;
  const outPath = path.join(MEDIA_DIR, outName);
  if (mp4Compatible(meta)) {
    await run("ffmpeg", ["-y", "-i", inputPath, "-c", "copy", "-movflags", "+faststart", outPath],
      { maxBuffer: 1024 * 1024 * 64 });
  } else {
    await runFfmpeg([
      "-y", "-i", inputPath,
      "-vf", "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p",
      "-c:a", "aac", "-b:a", "80k", "-movflags", "+faststart",
      "-threads", String(FFMPEG_THREADS),
      outPath,
    ], false);
  }
  const finalMeta = await probe(outPath);
  const thumbName = await makeThumb(base, outPath, finalMeta.duration);
  const kind = finalMeta.height > finalMeta.width ? "short" : "video";
  return {
    filename: outName, filenameLow: null as string | null, thumb: thumbName,
    ...finalMeta, kind, bytesIn, bytesOut: fs.statSync(outPath).size,
  };
}

/**
 * Background compression pass for an already-stored video: re-encode
 * `${base}.mp4` with the compression-first settings and replace it in place
 * when the result is smaller; then (re)build the 480p variant.
 */
export async function compressVideoFile(base: string) {
  const outPath = path.join(MEDIA_DIR, `${base}.mp4`);
  const before = fs.statSync(outPath).size;
  const tmpPath = path.join(MEDIA_DIR, `${base}.cmp.mp4`);
  await transcodeCompressed(outPath, tmpPath);
  if (fs.existsSync(tmpPath) && fs.statSync(tmpPath).size < before) {
    fs.renameSync(tmpPath, outPath);
  } else {
    fs.rmSync(tmpPath, { force: true });
  }
  const meta = await probe(outPath);
  const filenameLow = await makeLowVariant(base, meta.height);
  return { filenameLow, bytesOut: fs.statSync(outPath).size, ...meta };
}

export const ORIG_MAX_BYTES = 256 * 1024 * 1024;

/**
 * Original-retention (feedback round 3, item 9): when the uploaded source is
 * higher resolution than the 720p stored version, keep the source itself as
 * an additional "original" file so viewers can pick the original resolution.
 * Conditions: source exceeds 720p (height > 720 or width > 1280), the source
 * is already MP4-compatible (H.264 + AAC/MP3/none) so it can be kept as a
 * lossless stream-copy remux (no re-encode), and it is at most 256MB.
 * Returns the stored file name, or null when no original is kept.
 */
export async function storeOriginal(inputPath: string, base: string): Promise<{ filename: string; width: number; height: number } | null> {
  try {
    const meta = await probe(inputPath);
    if (!meta.hasVideo || !mp4Compatible(meta)) return null;
    if (!(meta.height > 720 || meta.width > 1280)) return null;
    if (fs.statSync(inputPath).size > ORIG_MAX_BYTES) return null;
    const name = `${base}-orig.mp4`;
    const dest = path.join(MEDIA_DIR, name);
    await run("ffmpeg", ["-y", "-i", inputPath, "-c", "copy", "-movflags", "+faststart", dest],
      { maxBuffer: 1024 * 1024 * 64 });
    if (!fs.existsSync(dest)) return null;
    const m2 = await probe(dest);
    return { filename: name, width: m2.width, height: m2.height };
  } catch { return null; }
}

/**
 * Attach an original file to an existing (deduplicated) video: used when the
 * same file is re-uploaded after original retention was introduced. The
 * original is stored under the existing video's own base name, so the video
 * keeps its id and URL. Returns the stored info or null.
 */
export async function attachOriginalToExisting(inputPath: string, existingFilename: string): Promise<{ filename: string; width: number; height: number } | null> {
  const base = existingFilename.replace(/\.mp4$/i, "");
  return storeOriginal(inputPath, base);
}

/** Convert an SRT timestamp (00:01:02,500) to WebVTT (00:01:02.500). */
function srtTimeToVtt(t: string): string {
  return t.trim().replace(",", ".");
}

/**
 * Store an uploaded subtitle file as WebVTT (browsers only accept VTT in <track>).
 * Accepts .vtt (validated) and .srt (converted). Returns the stored file name.
 */
export async function saveSubtitle(inputPath: string, base: string, format: "srt" | "vtt"): Promise<string> {
  const raw = fs.readFileSync(inputPath, "utf8").replace(/^\uFEFF/, "");
  let vtt: string;
  if (format === "vtt") {
    if (!/^\s*WEBVTT/.test(raw)) throw new Error("invalid WebVTT file (missing WEBVTT header)");
    vtt = raw;
  } else {
    const lines = raw.replace(/\r\n/g, "\n").split("\n");
    const out: string[] = ["WEBVTT", ""];
    for (const line of lines) {
      const m = line.match(/^(\d{2}:\d{2}:\d{2},\d{3})\s+-->\s+(\d{2}:\d{2}:\d{2},\d{3})(.*)$/);
      if (m) out.push(`${srtTimeToVtt(m[1])} --> ${srtTimeToVtt(m[2])}${m[3]}`);
      else out.push(line);
    }
    vtt = out.join("\n");
    if (!vtt.includes("-->")) throw new Error("invalid SRT file (no cues found)");
  }
  const name = `${base}.vtt`;
  fs.writeFileSync(path.join(MEDIA_DIR, name), vtt, "utf8");
  return name;
}

/** Normalize a user-supplied thumbnail image to a stored JPG. Returns the stored file name. */
export async function saveCustomThumbnail(inputPath: string, base: string): Promise<string> {
  const name = `${base}-custom.jpg`;
  const out = path.join(MEDIA_DIR, name);
  await run("ffmpeg", [
    "-y", "-i", inputPath, "-frames:v", "1",
    "-vf", "scale='min(1280,iw)':-2", "-q:v", "3", out,
  ]);
  if (!fs.existsSync(out)) throw new Error("thumbnail processing failed");
  return name;
}
