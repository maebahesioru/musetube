import path from "node:path";
import getDb, { MEDIA_DIR } from "./db";
import { compressVideoFile } from "./media";
import { autoTranscribe } from "./transcription";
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
 */

type JobRow = { id: number; video_id: number; base: string; has_subtitle: number };

/** Processing stages, surfaced to uploaders via the API (see db.publicVideo). */
export type ProcessStep = "compress" | "transcribe" | "haas";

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
  // Migration for tables created before the step column existed.
  const cols = db.prepare("PRAGMA table_info(process_jobs)").all() as { name: string }[];
  if (!cols.some((c) => c.name === "step")) {
    db.exec("ALTER TABLE process_jobs ADD COLUMN step TEXT");
  }
  // Jobs left "running" by a previous process are stale: requeue them.
  db.prepare("UPDATE process_jobs SET status = 'queued' WHERE status = 'running'").run();
  tableReady = true;
}

/** Enqueue background processing; returns the job id for status polling. */
export function enqueueVideoProcessing(videoId: number, base: string, hasSubtitle: boolean): number {
  ensureTable();
  const info = getDb().prepare(
    "INSERT INTO process_jobs (video_id, base, has_subtitle, step) VALUES (?, ?, ?, 'compress')",
  ).run(videoId, base, hasSubtitle ? 1 : 0);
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

async function runLoop() {
  const db = getDb();
  for (;;) {
    const job = db.prepare(
      "SELECT id, video_id, base, has_subtitle FROM process_jobs WHERE status = 'queued' ORDER BY id ASC LIMIT 1",
    ).get() as unknown as JobRow | undefined;
    if (!job) return;
    db.prepare("UPDATE process_jobs SET status = 'running' WHERE id = ?").run(job.id);
    try {
      const mediaPath = path.join(MEDIA_DIR, `${job.base}.mp4`);
      // 1) Compression (replaces the stored file in place when smaller).
      setStep(db, job.id, "compress");
      const { filenameLow } = await compressVideoFile(job.base);
      // Always write back, including null: when the 480p variant was
      // discarded by the no-growth guard, a stale filename_low must not
      // keep pointing at a file that no longer exists.
      db.prepare("UPDATE videos SET filename_low = ? WHERE id = ?").run(filenameLow, job.video_id);
      // 2) Transcription — skipped entirely when a subtitle was attached.
      if (!job.has_subtitle) {
        setStep(db, job.id, "transcribe");
        const tr = await autoTranscribe(job.base, mediaPath).catch(() => null);
        if (tr && tr.status === "ok" && tr.subtitle) {
          db.prepare("UPDATE videos SET subtitle = ?, subtitle_auto = 1 WHERE id = ?").run(tr.subtitle, job.video_id);
        }
        setStep(db, job.id, "haas");
        const haas = await haasTranscribe(job.base, mediaPath).catch(() => null);
        if (haas && haas.status === "ok" && haas.transcript) {
          db.prepare("UPDATE videos SET transcript = ? WHERE id = ?").run(haas.transcript, job.video_id);
        }
      }
      db.prepare("UPDATE process_jobs SET status = 'done', finished_at = datetime('now') WHERE id = ?").run(job.id);
    } catch (e) {
      db.prepare("UPDATE process_jobs SET status = 'error', error = ?, finished_at = datetime('now') WHERE id = ?")
        .run(e instanceof Error ? e.message : String(e), job.id);
    }
  }
}
