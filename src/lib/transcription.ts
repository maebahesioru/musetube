import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "./db";
import { bgWrap, WHISPER_THREADS } from "./bg";

/**
 * Automatic transcription for videos uploaded without subtitles.
 * Pipeline (all local): ffprobe checks for an audio stream first
 * (no audio = nothing to transcribe), then faster-whisper (VAD on,
 * so silent audio yields zero cues) writes a WebVTT that is stored
 * as the video's subtitle and flagged auto-generated.
 * Fail-open: any failure is logged and the upload proceeds without
 * subtitles.
 */
const PYTHON = process.env.MUSETUBE_TRANSCRIBE_PYTHON || "/opt/transcribe-venv/bin/python";
const SCRIPT = process.env.MUSETUBE_TRANSCRIBE_SCRIPT || path.join(process.cwd(), "scripts", "transcribe.py");

function run(cmd: string, args: string[], timeoutMs: number, extraEnv?: Record<string, string>): Promise<{ stdout: string; code: number }> {
  return new Promise((resolve) => {
    // Transcription only runs from the background queue: nice it and cap
    // the whisper CPU threads so it cannot starve the origin (lib/bg.ts).
    const [wrappedCmd, wrappedArgs] = bgWrap(cmd, args);
    execFile(wrappedCmd, wrappedArgs, {
      timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, MUSETUBE_WHISPER_THREADS: String(WHISPER_THREADS), ...(extraEnv || {}) },
    }, (err, stdout) => {
      resolve({ stdout: String(stdout || ""), code: err ? 1 : 0 });
    });
  });
}

export type TranscriptionResult =
  | { status: "ok"; subtitle: string; cues: number }
  | { status: "no_audio" | "silent" | "empty" | "skipped" | "error"; detail?: string };

export type TranscribeMode = "vad" | "vad_sensitive" | "no_vad";

export async function autoTranscribe(base: string, mediaPath: string, mode: TranscribeMode = "vad"): Promise<TranscriptionResult> {
  if (!fs.existsSync(PYTHON) || !fs.existsSync(SCRIPT)) {
    return { status: "skipped", detail: "transcriber not installed" };
  }
  const wav = path.join(MEDIA_DIR, `${base}.audio.wav`);
  const vttTmp = path.join(MEDIA_DIR, `${base}.auto.vtt.tmp`);
  try {
    const probe = await run("ffprobe", ["-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", mediaPath], 30_000);
    if (!probe.stdout.trim()) return { status: "no_audio" };
    const ext = await run("ffmpeg", ["-y", "-v", "error", "-i", mediaPath, "-vn", "-ac", "1", "-ar", "16000", wav], 300_000);
    if (ext.code !== 0 || !fs.existsSync(wav)) return { status: "error", detail: "audio extract failed" };
    // Silent audio: faster-whisper runs with VAD filtering, so a silent
    // track simply yields zero cues and is reported as "empty".
    const tr = await run(PYTHON, [SCRIPT, wav, vttTmp], 1_200_000,
      { MUSETUBE_WHISPER_VAD: mode === "no_vad" ? "off" : mode === "vad_sensitive" ? "sensitive" : "on" });
    const line = tr.stdout.trim().split("\n").filter(Boolean).pop() || "";
    let parsed: { status?: string; cues?: number } = {};
    try { parsed = JSON.parse(line); } catch { /* fall through */ }
    if (parsed.status === "ok" && fs.existsSync(vttTmp)) {
      const finalName = `${base}.auto.vtt`;
      fs.renameSync(vttTmp, path.join(MEDIA_DIR, finalName));
      console.log(`[transcription] ${base}: ok (${parsed.cues} cues)`);
      return { status: "ok", subtitle: finalName, cues: parsed.cues || 0 };
    }
    console.log(`[transcription] ${base}: ${parsed.status || "error"}`);
    return { status: parsed.status === "empty" ? "empty" : "error", detail: line.slice(0, 200) };
  } catch (e) {
    console.log(`[transcription] ${base}: exception ${String(e).slice(0, 200)}`);
    return { status: "error", detail: String(e).slice(0, 200) };
  } finally {
    fs.rmSync(wav, { force: true });
    fs.rmSync(vttTmp, { force: true });
  }
}
