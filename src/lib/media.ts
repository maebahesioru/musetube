import { execFile } from "node:child_process";
import { promisify } from "node:util";
import path from "node:path";
import fs from "node:fs";
import { MEDIA_DIR } from "./db";

const run = promisify(execFile);

export interface ProbeResult { duration: number; width: number; height: number; hasVideo: boolean }

export async function probe(file: string): Promise<ProbeResult> {
  const { stdout } = await run("ffprobe", [
    "-v", "error", "-show_entries", "format=duration", "-show_entries", "stream=codec_type,width,height",
    "-of", "json", file,
  ]);
  const j = JSON.parse(stdout);
  const v = (j.streams || []).find((s: { codec_type: string }) => s.codec_type === "video");
  return {
    duration: parseFloat(j.format?.duration || "0"),
    width: v?.width || 0,
    height: v?.height || 0,
    hasVideo: !!v,
  };
}

/**
 * Store an uploaded video: transcode to web-friendly MP4 (H.264/AAC, faststart)
 * when needed, and generate a thumbnail. Returns stored file names + metadata.
 */
export async function ingestVideo(inputPath: string, base: string) {
  const meta = await probe(inputPath);
  if (!meta.hasVideo) throw new Error("no video stream found");
  const outName = `${base}.mp4`;
  const outPath = path.join(MEDIA_DIR, outName);
  // Re-encode only when the source is not already a small mp4; keep MVP simple and always
  // normalize to H.264 mp4 so every browser can play it, capping at 1280px on the long side.
  await run("ffmpeg", [
    "-y", "-i", inputPath,
    "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
    "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
    outPath,
  ], { maxBuffer: 1024 * 1024 * 64 });
  const finalMeta = await probe(outPath);
  const thumbName = `${base}.jpg`;
  const at = Math.min(1, Math.max(0.1, finalMeta.duration / 4));
  await run("ffmpeg", [
    "-y", "-ss", String(at), "-i", outPath, "-frames:v", "1",
    "-vf", "scale=640:-2", path.join(MEDIA_DIR, thumbName),
  ]);
  if (!fs.existsSync(path.join(MEDIA_DIR, thumbName))) throw new Error("thumbnail generation failed");
  const kind = finalMeta.height > finalMeta.width ? "short" : "video";
  return { filename: outName, thumb: thumbName, ...finalMeta, kind };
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
