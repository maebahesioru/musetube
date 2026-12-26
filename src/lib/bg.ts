import fs from "node:fs";

/**
 * Resource guard for background (queue) work.
 *
 * The server CPU is thin and shared with the origin that serves every
 * page and video. Background jobs (compression transcode, transcription,
 * haas) must never be able to starve it, so they run:
 *   - strictly one at a time (see lib/processQueue.ts),
 *   - with ffmpeg encoder threads capped (MUSETUBE_FFMPEG_THREADS,
 *     default 1),
 *   - at lowered scheduling priority via `nice` when available
 *     (MUSETUBE_BG_NICE, default 10; set MUSETUBE_BG_NICE=off to disable).
 * The upload request path itself is NOT niced — it should answer fast —
 * but its fallback transcode still respects the thread cap.
 */

function parsePositiveInt(v: string | undefined, fallback: number): number {
  const n = Number.parseInt(v || "", 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** ffmpeg thread cap applied to every encode in the app. */
export const FFMPEG_THREADS = parsePositiveInt(process.env.MUSETUBE_FFMPEG_THREADS, 1);

/** faster-whisper (ctranslate2) CPU threads for background transcription. */
export const WHISPER_THREADS = parsePositiveInt(process.env.MUSETUBE_WHISPER_THREADS, 2);

const niceLevel = (() => {
  const raw = (process.env.MUSETUBE_BG_NICE || "10").trim().toLowerCase();
  if (raw === "off" || raw === "none") return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n >= 0 && n <= 19 ? n : 10;
})();

let niceBinCache: string | null | undefined;
function niceBin(): string | null {
  if (niceBinCache !== undefined) return niceBinCache;
  niceBinCache = null;
  if (niceLevel !== null) {
    for (const p of ["/usr/bin/nice", "/bin/nice"]) {
      if (fs.existsSync(p)) { niceBinCache = p; break; }
    }
  }
  return niceBinCache;
}

/**
 * Wrap a command so it runs at background priority. Returns the command
 * and args to spawn; unchanged when nice is unavailable or disabled.
 */
export function bgWrap(cmd: string, args: string[]): [string, string[]] {
  const bin = niceBin();
  if (!bin || niceLevel === null) return [cmd, args];
  return [bin, ["-n", String(niceLevel), cmd, ...args]];
}
