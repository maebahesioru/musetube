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
  // Low-resolution variant (480p) for the player's quality selector, when the
  // stored video is tall enough for it to make sense.
  let filenameLow: string | null = null;
  if (finalMeta.height >= 720) {
    const lowName = `${base}-480.mp4`;
    const lowPath = path.join(MEDIA_DIR, lowName);
    try {
      await run("ffmpeg", [
        "-y", "-i", outPath,
        "-vf", "scale='min(854,iw)':'min(480,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "28",
        "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart",
        lowPath,
      ], { maxBuffer: 1024 * 1024 * 64 });
      if (fs.existsSync(lowPath)) filenameLow = lowName;
    } catch { filenameLow = null; }
  }
  const thumbName = `${base}.jpg`;
  const at = Math.min(1, Math.max(0.1, finalMeta.duration / 4));
  await run("ffmpeg", [
    "-y", "-ss", String(at), "-i", outPath, "-frames:v", "1",
    "-vf", "scale=640:-2", path.join(MEDIA_DIR, thumbName),
  ]);
  if (!fs.existsSync(path.join(MEDIA_DIR, thumbName))) throw new Error("thumbnail generation failed");
  const kind = finalMeta.height > finalMeta.width ? "short" : "video";
  return { filename: outName, filenameLow, thumb: thumbName, ...finalMeta, kind };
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
