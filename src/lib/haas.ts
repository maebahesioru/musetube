import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "./db";
import { bgWrap } from "./bg";

/**
 * Haas-ja-v1.0-Ternary plain-text transcription (first-pass transcript).
 * Haas has no timestamps, so it does not replace the timed WebVTT from
 * faster-whisper; its text is stored as a separate transcript file that
 * viewing Muses can read directly (fast first pass, strong on Japanese
 * proper nouns). Enabled only when the runtime is installed:
 *   MUSETUBE_HAAS_PYTHON (default /opt/haas-venv/bin/python)
 *   MUSETUBE_HAAS_DIR    (default /opt/haas — haas.py + weights there)
 * Fail-open like the other local AI steps.
 */
const PYTHON = process.env.MUSETUBE_HAAS_PYTHON || "/opt/haas-venv/bin/python";
const DIR = process.env.MUSETUBE_HAAS_DIR || "/opt/haas";

function run(cmd: string, args: string[], cwd: string, timeoutMs: number): Promise<{ stdout: string; code: number }> {
  return new Promise((resolve) => {
    // Haas only runs from the background queue: nice it (lib/bg.ts).
    const [wrappedCmd, wrappedArgs] = bgWrap(cmd, args);
    execFile(wrappedCmd, wrappedArgs, { cwd, timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout) => {
      resolve({ stdout: String(stdout || ""), code: err ? 1 : 0 });
    });
  });
}

export type HaasResult =
  | { status: "ok"; transcript: string }
  | { status: "skipped" | "empty" | "error"; detail?: string };

export async function haasTranscribe(base: string, mediaPath: string): Promise<HaasResult> {
  const script = path.join(DIR, "haas.py");
  if (!fs.existsSync(PYTHON) || !fs.existsSync(script)) {
    return { status: "skipped", detail: "haas runtime not installed" };
  }
  const wav = path.join(MEDIA_DIR, `${base}.haas.wav`);
  try {
    const ext = await run("ffmpeg", ["-y", "-v", "error", "-i", mediaPath, "-vn", "-ac", "1", "-ar", "16000", wav], DIR, 300_000);
    if (ext.code !== 0 || !fs.existsSync(wav)) return { status: "error", detail: "audio extract failed" };
    // Thin server CPU: keep the default low; the job is niced anyway.
    const threads = process.env.MUSETUBE_HAAS_THREADS || "2";
    const r = await run(PYTHON, [script, wav, "--threads", threads], DIR, 1_200_000);
    const text = r.stdout.trim();
    if (r.code !== 0 || !text) {
      console.log(`[haas] ${base}: ${r.code !== 0 ? "error" : "empty"}`);
      return { status: r.code !== 0 ? "error" : "empty" };
    }
    const name = `${base}.transcript.txt`;
    fs.writeFileSync(path.join(MEDIA_DIR, name), text + "\n", "utf-8");
    console.log(`[haas] ${base}: ok (${text.length} chars)`);
    return { status: "ok", transcript: name };
  } catch (e) {
    return { status: "error", detail: String(e).slice(0, 200) };
  } finally {
    fs.rmSync(wav, { force: true });
  }
}
