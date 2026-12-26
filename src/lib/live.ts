import { spawn, execFile, type ChildProcess } from "node:child_process";
import { promisify } from "node:util";
import { once } from "node:events";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import getDb, { MEDIA_DIR, type StreamRow } from "./db";
import { hashToken } from "./auth";
import { ingestVideo, probe } from "./media";
import { clearViewers } from "./viewers";

const run = promisify(execFile);

// ---------------------------------------------------------------------------
// Live streaming on MuseTube.
//
// Ingest: a channel pushes an MPEG-TS stream over HTTPS to
//   POST /api/live/ingest/<streamKey>
// (ffmpeg: `ffmpeg -re -i in.mp4 -c:v libx264 -c:a aac -f mpegts <url>`).
// The server pipes the TS into ffmpeg, which produces an HLS playlist under
// data/media/live/<streamId>/ (served by /media/live/<id>/<file>), and also
// records the raw TS to rec.ts. When the stream ends, rec.ts is normalized
// with the usual ingestVideo() pipeline and the videos row flips from
// kind='live' to kind='video' (the archive), keeping likes/comments/views.
// ---------------------------------------------------------------------------

export function liveDir(streamId: number): string {
  return path.join(MEDIA_DIR, "live", String(streamId));
}

interface ActiveIngest {
  proc: ChildProcess;
  cancel: () => void;
  thumbTimer?: NodeJS.Timeout;
}
const g = globalThis as unknown as {
  __musetubeActive?: Map<number, ActiveIngest>;
  __musetubeFinalizing?: Set<number>;
};
function activeMap(): Map<number, ActiveIngest> {
  if (!g.__musetubeActive) g.__musetubeActive = new Map();
  return g.__musetubeActive;
}
function finalizingSet(): Set<number> {
  if (!g.__musetubeFinalizing) g.__musetubeFinalizing = new Set();
  return g.__musetubeFinalizing;
}

export function isIngesting(streamId: number): boolean {
  return activeMap().has(streamId);
}

export function getStream(id: number): StreamRow | undefined {
  return getDb().prepare("SELECT * FROM streams WHERE id = ?").get(id) as unknown as StreamRow | undefined;
}

export function createStream(
  channelId: number,
  input: { title: string; description?: string; category?: string },
): { stream: StreamRow; key: string } {
  sweepStaleStreams();
  const key = "mt_live_" + crypto.randomBytes(24).toString("base64url");
  const db = getDb();
  const info = db
    .prepare("INSERT INTO streams (channel_id, title, description, category, key_hash) VALUES (?, ?, ?, ?, ?)")
    .run(channelId, input.title, (input.description || "").slice(0, 5000), input.category || "", hashToken(key));
  const stream = getStream(Number(info.lastInsertRowid))!;
  return { stream, key };
}

export function findStreamByKey(key: string): StreamRow | undefined {
  if (!key) return undefined;
  return getDb().prepare("SELECT * FROM streams WHERE key_hash = ?").get(hashToken(key)) as unknown as StreamRow | undefined;
}

/** Streams left in 'live' by a server restart (no ingest process) get archived. */
export function sweepStaleStreams(): void {
  const rows = getDb().prepare("SELECT * FROM streams WHERE status = 'live'").all() as unknown as StreamRow[];
  for (const s of rows) {
    if (!isIngesting(s.id)) void finalizeArchive(s.id);
  }
}

async function ensureLiveVideoRow(stream: StreamRow): Promise<number> {
  const db = getDb();
  if (stream.video_id) return stream.video_id;
  const info = db
    .prepare("INSERT INTO videos (channel_id, title, description, filename, thumb, duration, width, height, kind, category) VALUES (?, ?, ?, '', NULL, 0, 0, 0, 'live', ?)")
    .run(stream.channel_id, stream.title, stream.description, stream.category || "ライブ");
  const videoId = Number(info.lastInsertRowid);
  db.prepare("UPDATE streams SET video_id = ?, status = 'live', started_at = datetime('now') WHERE id = ?").run(videoId, stream.id);
  return videoId;
}

async function tryLiveThumbnail(streamId: number, videoId: number, attempt: number): Promise<void> {
  const dir = liveDir(streamId);
  const rec = path.join(dir, "rec.ts");
  const thumbName = `live-${streamId}.jpg`;
  const thumbPath = path.join(MEDIA_DIR, thumbName);
  try {
    if (!fs.existsSync(rec) || fs.statSync(rec).size < 64 * 1024) throw new Error("rec too small");
    await run("ffmpeg", [
      "-y", "-ss", "0.5", "-i", rec, "-frames:v", "1",
      "-vf", "scale=640:-2", thumbPath,
    ]);
    if (!fs.existsSync(thumbPath)) throw new Error("no thumb");
    const meta = await probe(rec).catch(() => null);
    const db = getDb();
    if (meta && meta.hasVideo) {
      db.prepare("UPDATE videos SET thumb = ?, width = ?, height = ? WHERE id = ? AND kind = 'live'")
        .run(thumbName, meta.width, meta.height, videoId);
    } else {
      db.prepare("UPDATE videos SET thumb = ? WHERE id = ? AND kind = 'live'").run(thumbName, videoId);
    }
  } catch {
    if (attempt < 4) {
      setTimeout(() => { void tryLiveThumbnail(streamId, videoId, attempt + 1); }, 5000);
    }
  }
}

/**
 * Consume an MPEG-TS request body for a stream: fan it out to the recording
 * file and to ffmpeg (HLS). Resolves after ffmpeg exits; archive conversion
 * is kicked off in the background.
 */
export async function startIngest(stream: StreamRow, body: ReadableStream<Uint8Array>): Promise<void> {
  const actives = activeMap();
  if (actives.has(stream.id)) throw new Error("stream is already ingesting");
  const dir = liveDir(stream.id);
  fs.mkdirSync(dir, { recursive: true });
  const recPath = path.join(dir, "rec.ts");
  const videoId = await ensureLiveVideoRow(stream);

  const proc = spawn("ffmpeg", [
    "-hide_banner", "-loglevel", "warning",
    "-i", "pipe:0",
    "-map", "0:v:0", "-map", "0:a:0?",
    "-vf", "scale='min(1280,iw)':'min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2",
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
    "-g", "48", "-keyint_min", "48", "-sc_threshold", "0",
    "-c:a", "aac", "-b:a", "96k", "-ar", "44100",
    "-f", "hls", "-hls_time", "2", "-hls_list_size", "0",
    "-hls_flags", "append_list",
    "-hls_segment_filename", path.join(dir, "seg-%05d.ts"),
    path.join(dir, "index.m3u8"),
  ], { stdio: ["pipe", "ignore", "pipe"] });
  let ffmpegErr = "";
  proc.stderr?.on("data", (d: Buffer) => { ffmpegErr = (ffmpegErr + d.toString()).slice(-2000); });

  const reader = body.getReader();
  const entry: ActiveIngest = {
    proc,
    cancel: () => { void reader.cancel().catch(() => undefined); },
  };
  actives.set(stream.id, entry);
  entry.thumbTimer = setTimeout(() => { void tryLiveThumbnail(stream.id, videoId, 0); }, 6000);

  const recOut = fs.createWriteStream(recPath, { flags: "a" });
  const exited = once(proc, "exit").catch(() => [null, null] as const);
  // Behind proxies/tunnels the request body's close is not always propagated
  // when the pusher finishes, which would leave ffmpeg waiting on stdin
  // forever. Delivery through the tunnel also arrives in bursts with long
  // gaps, so only treat a long silence (120s without a single chunk) as the
  // end of the push.
  const IDLE_MS = 120_000;
  let bytesIn = 0;
  let chunksIn = 0;
  let endReason = "eof";
  const startedAt = Date.now();
  try {
    for (;;) {
      let timer: NodeJS.Timeout | undefined;
      const idle = new Promise<{ idle: true }>((res) => {
        timer = setTimeout(() => res({ idle: true }), IDLE_MS);
      });
      const result = await Promise.race([reader.read(), idle]);
      if (timer) clearTimeout(timer);
      if ("idle" in result) {
        endReason = "idle-timeout";
        try { proc.kill("SIGINT"); } catch { /* ignore */ }
        entry.cancel();
        break;
      }
      const { done, value } = result;
      if (done) break;
      if (!value) continue;
      bytesIn += value.byteLength;
      chunksIn++;
      recOut.write(Buffer.from(value));
      if (proc.stdin && !proc.stdin.destroyed) {
        if (!proc.stdin.write(Buffer.from(value))) {
          await Promise.race([once(proc.stdin, "drain"), exited]);
          if (proc.exitCode !== null) break;
        }
      } else break;
    }
  } catch {
    endReason = "reader-error-or-cancel";
    // pusher disconnected or reader cancelled (endStream) — finalize below.
  } finally {
    console.log(`[live] ingest stream ${stream.id}: ${bytesIn} bytes in ${chunksIn} chunks over ${Math.round((Date.now() - startedAt) / 1000)}s, end=${endReason}`);
    recOut.end();
    try { proc.stdin?.end(); } catch { /* already closed */ }
  }
  // ffmpeg normally exits as soon as stdin closes; never wait forever.
  const killTimer = setTimeout(() => { try { proc.kill("SIGKILL"); } catch { /* ignore */ } }, 15_000);
  await exited;
  clearTimeout(killTimer);
  if (entry.thumbTimer) clearTimeout(entry.thumbTimer);
  actives.delete(stream.id);
  if (ffmpegErr) console.error(`[live ${stream.id}] ffmpeg: ${ffmpegErr.trim().split("\n").slice(-3).join(" | ")}`);
  void finalizeArchive(stream.id);
}

/** Convert the recording into a normal archive video and mark the stream ended. */
export async function finalizeArchive(streamId: number): Promise<void> {
  const fin = finalizingSet();
  if (fin.has(streamId)) return;
  fin.add(streamId);
  try {
    const db = getDb();
    const stream = getStream(streamId);
    if (!stream || stream.status === "ended") return;
    const dir = liveDir(streamId);
    const playlist = path.join(dir, "index.m3u8");
    try {
      if (fs.existsSync(playlist)) {
        const text = fs.readFileSync(playlist, "utf8");
        if (!text.includes("#EXT-X-ENDLIST")) fs.appendFileSync(playlist, "#EXT-X-ENDLIST\n");
      }
    } catch { /* playlist may not exist for very short streams */ }

    const videoId = stream.video_id;
    const recPath = path.join(dir, "rec.ts");
    let archived = false;
    if (videoId && fs.existsSync(recPath) && fs.statSync(recPath).size > 16 * 1024) {
      try {
        const meta = await probe(recPath);
        if (meta.hasVideo && meta.duration > 0.5) {
          const stored = await ingestVideo(recPath, `live-${streamId}-archive`);
          db.prepare("UPDATE videos SET filename = ?, thumb = ?, duration = ?, width = ?, height = ?, kind = 'video' WHERE id = ?")
            .run(stored.filename, stored.thumb, stored.duration, stored.width, stored.height, videoId);
          archived = true;
        }
      } catch (e) {
        console.error(`[live ${streamId}] archive conversion failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    if (videoId && !archived) {
      // Nothing usable was recorded: drop the placeholder live row so the
      // catalog is not left with an unplayable entry.
      const s2 = getStream(streamId);
      const hasPlaylist = fs.existsSync(playlist) && fs.statSync(playlist).size > 0;
      if (!hasPlaylist || !s2 || s2.status !== "live") {
        db.prepare("DELETE FROM videos WHERE id = ? AND kind = 'live'").run(videoId);
        db.prepare("UPDATE streams SET video_id = NULL WHERE id = ?").run(streamId);
      }
    }
    if (archived) {
      fs.rmSync(dir, { recursive: true, force: true });
      const thumbName = `live-${streamId}.jpg`;
      fs.rmSync(path.join(MEDIA_DIR, thumbName), { force: true });
    }
    if (videoId) clearViewers(videoId);
    db.prepare("UPDATE streams SET status = 'ended', ended_at = datetime('now') WHERE id = ?").run(streamId);
  } finally {
    fin.delete(streamId);
  }
}

/** End a stream owned by the given channel (stops a running ingest). */
export async function endStream(streamId: number): Promise<StreamRow | undefined> {
  const entry = activeMap().get(streamId);
  if (entry) {
    try { entry.proc.kill("SIGINT"); } catch { /* ignore */ }
    entry.cancel();
    // The ingest loop observes the exit and triggers finalizeArchive.
    for (let i = 0; i < 50 && activeMap().has(streamId); i++) {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await finalizeArchive(streamId);
  return getStream(streamId);
}
