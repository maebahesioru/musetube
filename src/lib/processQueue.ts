import path from "node:path";
import getDb, { MEDIA_DIR } from "./db";
import { compressVideoFile } from "./media";
import { autoTranscribe, type TranscriptionResult } from "./transcription";
import { haasTranscribe } from "./haas";

/**
 * Background processing queue for uploads.
 *
 * Design premise: CPU is thin on both the Muse side and the server side,
 * so the upload request itself only does the cheapest work that makes the
 * video playable (see ingestVideoFast). Everything heavy — the real
 * compression transcode, automatic transcription, and the haas pass — is
 * queued here and processed strictly one job at a time. Jobs are persisted
 * in SQLite so a restart resumes them instead of losing the work.
 * Transcription is skipped when the uploader attached their own subtitle.
 *
 * Subtitle policy (owner direction, 2026-12-27, final): transcription
 * is CLIENT-side. The server (VM100) is low-spec, so this queue never
 * transcribes uploads by default — uploaders transcribe on their own
 * machine (browser page /transcribe with in-browser Whisper, or the
 * tools/client-transcribe CLI) and attach the subtitle with the
 * upload. Client transcription is best-effort: devices that cannot
 * run it simply upload without subtitles, and publication is never
 * blocked. The server-side ladder below (VAD pass → VAD-off retry →
 * bounded job retries) exists only for explicitly enqueued one-off
 * backfill jobs (kind='subtitle') and when MUSETUBE_SERVER_TRANSCRIBE=1
 * is set for a maintenance run. subtitle_state records the outcome
 * (attached / auto / none / no_speech / failed) for display only.
 */

type JobRow = {
  id: number; video_id: number; base: string; has_subtitle: number;
  step: string | null; attempts: number; kind: string;
};

/** Processing stages, surfaced to uploaders via the API (see db.publicVideo). */
export type ProcessStep = "compress" | "transcribe" | "haas";

/** Job-level retries for a failed transcription generation. */
const MAX_TRANSCRIBE_ATTEMPTS = 3;
const RETRY_DELAY_MINUTES = [5, 15, 45];

let tableReady = false;
function ensureTable() {
  if (tableReady) return;
  const db = getDb();
  db.exec(`CREATE TABLE IF NOT EXISTS process_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    video_id INTEGER NOT NULL,
    base TEXT NOT NULL,
    has_subtitle INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'queued',
    step TEXT,
    error TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    finished_at TEXT
  )`);
  // Migrations for tables created before these columns existed.
  const cols = db.prepare("PRAGMA table_info(process_jobs)").all() as { name: string }[];
  const has = (n: string) => cols.some((c) => c.name === n);
  if (!has("step")) db.exec("ALTER TABLE process_jobs ADD COLUMN step TEXT");
  if (!has("attempts")) db.exec("ALTER TABLE process_jobs ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0");
  if (!has("kind")) db.exec("ALTER TABLE process_jobs ADD COLUMN kind TEXT NOT NULL DEFAULT 'process'");
  if (!has("not_before")) db.exec("ALTER TABLE process_jobs ADD COLUMN not_before TEXT");
  // Jobs left "running" by a previous process are stale: requeue them.
  db.prepare("UPDATE process_jobs SET status = 'queued' WHERE status = 'running'").run();
  tableReady = true;
}

function setSubtitleState(db: ReturnType<typeof getDb>, videoId: number, state: string) {
  try {
    db.prepare("UPDATE videos SET subtitle_state = ? WHERE id = ?").run(state, videoId);
  } catch { /* column may not exist on a very old DB; state is display-only */ }
}

/** Server-side transcription is opt-in (one-off backfill maintenance);
 * the standing design is client-side transcription. */
const SERVER_TRANSCRIBE = process.env.MUSETUBE_SERVER_TRANSCRIBE === "1";

/** Enqueue background processing; returns the job id for status polling. */
export function enqueueVideoProcessing(videoId: number, base: string, hasSubtitle: boolean): number {
  ensureTable();
  const db = getDb();
  const info = db.prepare(
    "INSERT INTO process_jobs (video_id, base, has_subtitle, step) VALUES (?, ?, ?, 'compress')",
  ).run(videoId, base, hasSubtitle ? 1 : 0);
  setSubtitleState(db, videoId, hasSubtitle ? "attached" : "none");
  kick();
  return Number(info.lastInsertRowid);
}

/**
 * Enqueue a subtitle-only job (backfill / re-run for videos uploaded
 * before the queue existed, or whose first pass found no speech).
 * Skips compression; runs transcription (+ haas when the plain-text
 * transcript is still missing). No-op when a subtitle job for the
 * video is already queued or running.
 */
export function enqueueSubtitleJob(videoId: number, base: string): number | null {
  ensureTable();
  const db = getDb();
  const existing = db.prepare(
    "SELECT id FROM process_jobs WHERE video_id = ? AND kind = 'subtitle' AND status IN ('queued', 'running') LIMIT 1",
  ).get(videoId) as { id: number } | undefined;
  if (existing) return null;
  const info = db.prepare(
    "INSERT INTO process_jobs (video_id, base, has_subtitle, kind, step) VALUES (?, ?, 0, 'subtitle', 'transcribe')",
  ).run(videoId, base);
  setSubtitleState(db, videoId, "pending");
  kick();
  return Number(info.lastInsertRowid);
}

function setStep(db: ReturnType<typeof getDb>, jobId: number, step: ProcessStep) {
  db.prepare("UPDATE process_jobs SET step = ? WHERE id = ?").run(step, jobId);
}

let working = false;
function kick() {
  if (working) return;
  working = true;
  // Defer so the upload response is never blocked by queue startup.
  setImmediate(() => {
    runLoop().catch(() => { /* per-job errors are recorded on the job row */ })
      .finally(() => { working = false; });
  });
}

/** Resume any persisted jobs (called from instrumentation on server boot). */
export function resumeProcessQueue() {
  ensureTable();
  kick();
}

/**
 * One transcription attempt ladder for a video: VAD pass first; when
 * that finds no speech, one retry with VAD off (quieter/buried speech
 * the filter dropped). Returns the final result; "empty"/"no_audio"
 * are terminal (no detectable speech), anything else non-ok is a
 * generation failure the caller may retry at job level.
 */
async function transcribeLadder(base: string, mediaPath: string): Promise<TranscriptionResult> {
  const first = await autoTranscribe(base, mediaPath, "vad").catch(
    (): TranscriptionResult => ({ status: "error", detail: "transcriber threw" }),
  );
  if (first.status !== "empty") return first;
  console.log(`[transcription] ${base}: empty with VAD, retrying with VAD off`);
  return autoTranscribe(base, mediaPath, "no_vad").catch(
    (): TranscriptionResult => ({ status: "error", detail: "transcriber threw" }),
  );
}

async function runHaas(db: ReturnType<typeof getDb>, job: JobRow, mediaPath: string) {
  setStep(db, job.id, "haas");
  const haas = await haasTranscribe(job.base, mediaPath).catch(() => null);
  if (haas && haas.status === "ok" && haas.transcript) {
    db.prepare("UPDATE videos SET transcript = ? WHERE id = ?").run(haas.transcript, job.video_id);
  }
}

async function runLoop() {
  const db = getDb();
  for (;;) {
    const job = db.prepare(
      `SELECT id, video_id, base, has_subtitle, step, attempts, kind FROM process_jobs
       WHERE status = 'queued' AND (not_before IS NULL OR not_before <= datetime('now'))
       ORDER BY id ASC LIMIT 1`,
    ).get() as unknown as JobRow | undefined;
    if (!job) {
      // Nothing due right now; if a retry is scheduled for later, wake
      // up for it so retries do not depend on a future upload arriving.
      const next = db.prepare(
        "SELECT not_before FROM process_jobs WHERE status = 'queued' AND not_before IS NOT NULL ORDER BY not_before ASC LIMIT 1",
      ).get() as { not_before: string } | undefined;
      if (next) {
        const dueMs = new Date(`${next.not_before.replace(" ", "T")}Z`).getTime();
        const delay = Math.min(Math.max(dueMs - Date.now(), 5_000), 30 * 60_000);
        setTimeout(() => kick(), delay).unref?.();
      }
      return;
    }
    db.prepare("UPDATE process_jobs SET status = 'running', not_before = NULL WHERE id = ?").run(job.id);
    try {
      const mediaPath = path.join(MEDIA_DIR, `${job.base}.mp4`);
      const resumeAt = job.step || "compress";
      // 1) Compression (replaces the stored file in place when smaller).
      //    Skipped for subtitle-only jobs and when resuming a retried job.
      if (job.kind !== "subtitle" && resumeAt === "compress") {
        setStep(db, job.id, "compress");
        const { filenameLow } = await compressVideoFile(job.base);
        // Always write back, including null: when the 480p variant was
        // discarded by the no-growth guard, a stale filename_low must not
        // keep pointing at a file that no longer exists.
        db.prepare("UPDATE videos SET filename_low = ? WHERE id = ?").run(filenameLow, job.video_id);
      }
      // 2) Transcription — client-side by design. The server only runs
      //    it for explicitly enqueued backfill jobs (kind='subtitle')
      //    or when MUSETUBE_SERVER_TRANSCRIBE=1 is set for maintenance.
      if (!job.has_subtitle && (SERVER_TRANSCRIBE || job.kind === "subtitle")) {
        const v = db.prepare("SELECT subtitle, transcript FROM videos WHERE id = ?").get(job.video_id) as
          { subtitle: string | null; transcript: string | null } | undefined;
        if (v?.subtitle) {
          // A subtitle appeared meanwhile (attached later): requirement met.
          setSubtitleState(db, job.video_id, "attached");
        } else {
          setStep(db, job.id, "transcribe");
          setSubtitleState(db, job.video_id, "processing");
          const tr = await transcribeLadder(job.base, mediaPath);
          if (tr.status === "ok" && tr.subtitle) {
            db.prepare("UPDATE videos SET subtitle = ?, subtitle_auto = 1 WHERE id = ?").run(tr.subtitle, job.video_id);
            setSubtitleState(db, job.video_id, "auto");
          } else if (tr.status === "empty" || tr.status === "no_audio") {
            // No detectable speech even with VAD off: BGM/SE-only track.
            // Terminal, recorded as state — publication is unaffected.
            setSubtitleState(db, job.video_id, "no_speech");
            console.log(`[transcription] ${job.base}: no_speech (${tr.status})`);
          } else if (job.attempts + 1 < MAX_TRANSCRIBE_ATTEMPTS) {
            // Generation failure: requeue the remainder of this job
            // (transcribe + haas) with a bounded backoff.
            const delayMin = RETRY_DELAY_MINUTES[Math.min(job.attempts, RETRY_DELAY_MINUTES.length - 1)];
            const detail = "detail" in tr ? tr.detail || "" : "";
            db.prepare(
              `UPDATE process_jobs SET status = 'queued', step = 'transcribe', attempts = attempts + 1,
               error = ?, not_before = datetime('now', ?) WHERE id = ?`,
            ).run(`transcription ${tr.status}: ${detail}`.slice(0, 300), `+${delayMin} minutes`, job.id);
            setSubtitleState(db, job.video_id, "pending");
            console.log(`[transcription] ${job.base}: ${tr.status}, retry ${job.attempts + 1}/${MAX_TRANSCRIBE_ATTEMPTS} in ${delayMin}m`);
            continue;
          } else {
            setSubtitleState(db, job.video_id, "failed");
            db.prepare("UPDATE process_jobs SET error = ? WHERE id = ?")
              .run(`transcription failed after ${MAX_TRANSCRIBE_ATTEMPTS} attempts: ${tr.status}`.slice(0, 300), job.id);
            console.log(`[transcription] ${job.base}: failed after ${MAX_TRANSCRIBE_ATTEMPTS} attempts (${tr.status})`);
          }
        }
        // 3) Haas plain-text pass (subtitle jobs: only when missing).
        if (job.kind !== "subtitle" || !v?.transcript) {
          await runHaas(db, job, mediaPath);
        }
      }
      db.prepare("UPDATE process_jobs SET status = 'done', finished_at = datetime('now') WHERE id = ?").run(job.id);
    } catch (e) {
      db.prepare("UPDATE process_jobs SET status = 'error', error = ?, finished_at = datetime('now') WHERE id = ?")
        .run(e instanceof Error ? e.message : String(e), job.id);
    }
  }
}
