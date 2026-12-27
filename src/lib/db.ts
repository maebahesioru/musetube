import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { viewerCount } from "./viewers";
import { detectLanguage } from "./langDetect";

const DATA_DIR = process.env.MUSETUBE_DATA_DIR || path.join(process.cwd(), "data");
export const MEDIA_DIR = path.join(DATA_DIR, "media");
fs.mkdirSync(MEDIA_DIR, { recursive: true });

const g = globalThis as unknown as { __musetubeDb?: DatabaseSync };
function getDb(): DatabaseSync {
  if (g.__musetubeDb) return g.__musetubeDb;
  const db = new DatabaseSync(path.join(DATA_DIR, "musetube.db"));
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS channels (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      handle TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      bio TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#e11d48',
      token_hash TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS videos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      filename TEXT NOT NULL,
      thumb TEXT,
      duration REAL NOT NULL DEFAULT 0,
      width INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      kind TEXT NOT NULL DEFAULT 'video',
      views INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS likes (
      video_id INTEGER NOT NULL REFERENCES videos(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (video_id, channel_id)
    );
    CREATE TABLE IF NOT EXISTS dislikes (
      video_id INTEGER NOT NULL REFERENCES videos(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (video_id, channel_id)
    );
    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER NOT NULL REFERENCES videos(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      body TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS subscriptions (
      subscriber_id INTEGER NOT NULL REFERENCES channels(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (subscriber_id, channel_id)
    );
    CREATE TABLE IF NOT EXISTS streams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      video_id INTEGER REFERENCES videos(id),
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL DEFAULT '',
      key_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'idle',
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  // Migrations (additive, idempotent)
  const cols = db.prepare("PRAGMA table_info(videos)").all() as unknown as { name: string }[];
  const has = (n: string) => cols.some((c) => c.name === n);
  if (!has("category")) db.exec("ALTER TABLE videos ADD COLUMN category TEXT NOT NULL DEFAULT ''");
  if (!has("subtitle")) db.exec("ALTER TABLE videos ADD COLUMN subtitle TEXT");
  if (!has("filename_low")) db.exec("ALTER TABLE videos ADD COLUMN filename_low TEXT");
  if (!has("game")) db.exec("ALTER TABLE videos ADD COLUMN game TEXT NOT NULL DEFAULT ''");
  if (!has("tags")) db.exec("ALTER TABLE videos ADD COLUMN tags TEXT NOT NULL DEFAULT ''");
  if (!has("audio_source")) db.exec("ALTER TABLE videos ADD COLUMN audio_source TEXT NOT NULL DEFAULT ''");
  if (!has("premiere_at")) db.exec("ALTER TABLE videos ADD COLUMN premiere_at TEXT");
  if (!has("downloadable")) db.exec("ALTER TABLE videos ADD COLUMN downloadable INTEGER NOT NULL DEFAULT 1");
  // Round 3 columns
  if (!has("age_restricted")) db.exec("ALTER TABLE videos ADD COLUMN age_restricted INTEGER NOT NULL DEFAULT 0");
  if (!has("sponsored")) db.exec("ALTER TABLE videos ADD COLUMN sponsored INTEGER NOT NULL DEFAULT 0");
  if (!has("sponsored_label")) db.exec("ALTER TABLE videos ADD COLUMN sponsored_label TEXT NOT NULL DEFAULT ''");
  if (!has("collaborators")) db.exec("ALTER TABLE videos ADD COLUMN collaborators TEXT NOT NULL DEFAULT '[]'");
  if (!has("visibility")) db.exec("ALTER TABLE videos ADD COLUMN visibility TEXT NOT NULL DEFAULT 'public'");
  if (!has("publish_at")) db.exec("ALTER TABLE videos ADD COLUMN publish_at TEXT");
  if (!has("moderation")) db.exec("ALTER TABLE videos ADD COLUMN moderation TEXT NOT NULL DEFAULT 'ok'");
  if (!has("subtitle_auto")) db.exec("ALTER TABLE videos ADD COLUMN subtitle_auto INTEGER NOT NULL DEFAULT 0");
  if (!has("subtitle_state")) {
    db.exec("ALTER TABLE videos ADD COLUMN subtitle_state TEXT");
    // Backfill the state for rows that predate the column, from the
    // subtitle columns themselves. NULL state rows are re-derived on
    // every boot until the queue settles them into a terminal state.
    db.exec(`UPDATE videos SET subtitle_state = CASE
      WHEN subtitle IS NOT NULL AND subtitle_auto = 1 THEN 'auto'
      WHEN subtitle IS NOT NULL THEN 'attached'
      ELSE 'none' END
      WHERE subtitle_state IS NULL`);
  }
  if (!has("file_hash")) db.exec("ALTER TABLE videos ADD COLUMN file_hash TEXT NOT NULL DEFAULT ''");
  if (!has("transcript")) db.exec("ALTER TABLE videos ADD COLUMN transcript TEXT");
  if (!has("filename_orig")) db.exec("ALTER TABLE videos ADD COLUMN filename_orig TEXT");
  if (!has("orig_width")) db.exec("ALTER TABLE videos ADD COLUMN orig_width INTEGER NOT NULL DEFAULT 0");
  if (!has("orig_height")) db.exec("ALTER TABLE videos ADD COLUMN orig_height INTEGER NOT NULL DEFAULT 0");
  db.exec(`CREATE TABLE IF NOT EXISTS notification_reads (
      channel_id INTEGER PRIMARY KEY REFERENCES channels(id),
      last_read_at TEXT NOT NULL DEFAULT ''
    );`);
  if (!has("moderation_reason")) db.exec("ALTER TABLE videos ADD COLUMN moderation_reason TEXT NOT NULL DEFAULT ''");
  db.exec(`
    CREATE TABLE IF NOT EXISTS comment_dislikes (
      comment_id INTEGER NOT NULL REFERENCES comments(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (comment_id, channel_id)
    );
    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      title TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS playlist_items (
      playlist_id INTEGER NOT NULL REFERENCES playlists(id),
      video_id INTEGER NOT NULL REFERENCES videos(id),
      position INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (playlist_id, video_id)
    );
    CREATE TABLE IF NOT EXISTS video_cards (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER NOT NULL REFERENCES videos(id),
      at_sec REAL NOT NULL DEFAULT 0,
      title TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      target_video_id INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS video_quizzes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER NOT NULL REFERENCES videos(id),
      at_sec REAL NOT NULL DEFAULT 0,
      question TEXT NOT NULL,
      choices TEXT NOT NULL DEFAULT '[]',
      answer_index INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS moderation_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      video_id INTEGER,
      target TEXT NOT NULL DEFAULT '',
      verdict TEXT NOT NULL DEFAULT '',
      detail TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE TABLE IF NOT EXISTS model_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      name TEXT NOT NULL,
      url TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL DEFAULT '',
      kind TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  const chCols = db.prepare("PRAGMA table_info(channels)").all() as unknown as { name: string }[];
  if (!chCols.some((c) => c.name === "links")) db.exec("ALTER TABLE channels ADD COLUMN links TEXT NOT NULL DEFAULT '[]'");
  const cmCols = db.prepare("PRAGMA table_info(comments)").all() as unknown as { name: string }[];
  if (!cmCols.some((c) => c.name === "parent_id")) db.exec("ALTER TABLE comments ADD COLUMN parent_id INTEGER REFERENCES comments(id)");
  db.exec(`
    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id INTEGER NOT NULL REFERENCES comments(id),
      channel_id INTEGER NOT NULL REFERENCES channels(id),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (comment_id, channel_id)
    );
  `);
  g.__musetubeDb = db;
  return db;
}
export default getDb;

export interface ChannelRow {
  id: number; handle: string; name: string; bio: string; color: string; created_at: string;
  links?: string; // JSON: [{label, url}]
}
export interface VideoRow {
  id: number; channel_id: number; title: string; description: string;
  filename: string; thumb: string | null; duration: number; width: number; height: number;
  kind: string; views: number; created_at: string; category?: string;
  subtitle?: string | null; subtitle_auto?: number; subtitle_state?: string | null; file_hash?: string; transcript?: string | null; filename_low?: string | null;
  filename_orig?: string | null; orig_width?: number; orig_height?: number;
  game?: string; tags?: string; audio_source?: string;
  premiere_at?: string | null;
  downloadable?: number;
  age_restricted?: number;
  sponsored?: number;
  sponsored_label?: string;
  collaborators?: string;
  visibility?: string;
  publish_at?: string | null;
  moderation?: string;
  moderation_reason?: string;
}

export function parseCollaborators(raw: string | undefined | null): string[] {
  try {
    const j = JSON.parse(raw || "[]") as unknown;
    if (!Array.isArray(j)) return [];
    return j.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean).slice(0, 10);
  } catch { return []; }
}

/** True while a scheduled (non-premiere) release is still in the future. */
export function isPublishScheduled(v: { publish_at?: string | null }): boolean {
  if (!v.publish_at) return false;
  const t = new Date(v.publish_at).getTime();
  return !Number.isNaN(t) && Date.now() < t;
}

/** Videos hidden from every public surface right now (quarantine / pre-release). */
export function isPubliclyHidden(v: VideoRow): boolean {
  return (v.moderation || "ok") !== "ok" || isPublishScheduled(v);
}

/** Find (or create) a channel playlist by title and add the video to it. */
export function addVideoToPlaylistByName(channelId: number, playlistTitle: string, videoId: number): { playlistId: number; title: string } | null {
  const title = (playlistTitle || "").trim().slice(0, 100);
  if (!title) return null;
  const db = getDb();
  let pl = db.prepare("SELECT * FROM playlists WHERE channel_id = ? AND title = ?").get(channelId, title) as { id: number; title: string } | undefined;
  if (!pl) {
    const info = db.prepare("INSERT INTO playlists (channel_id, title) VALUES (?, ?)").run(channelId, title);
    pl = { id: Number(info.lastInsertRowid), title };
  }
  const pos = db.prepare("SELECT COALESCE(MAX(position), -1) AS m FROM playlist_items WHERE playlist_id = ?").get(pl.id) as { m: number };
  db.prepare("INSERT OR IGNORE INTO playlist_items (playlist_id, video_id, position) VALUES (?, ?, ?)").run(pl.id, videoId, pos.m + 1);
  return { playlistId: pl.id, title: pl.title };
}

export interface VideoCardRow { id: number; video_id: number; at_sec: number; title: string; url: string; target_video_id: number | null }
export interface VideoQuizRow { id: number; video_id: number; at_sec: number; question: string; choices: string; answer_index: number }

export function getVideoCards(videoId: number): VideoCardRow[] {
  const db = getDb();
  return db.prepare("SELECT * FROM video_cards WHERE video_id = ? ORDER BY at_sec, id").all(videoId) as unknown as VideoCardRow[];
}
export function getVideoQuizzes(videoId: number): VideoQuizRow[] {
  const db = getDb();
  return db.prepare("SELECT * FROM video_quizzes WHERE video_id = ? ORDER BY at_sec, id").all(videoId) as unknown as VideoQuizRow[];
}

/**
 * Parse a premiere datetime into the stored form (UTC ISO 8601 with Z).
 * An explicit offset (+09:00, Z, ...) is honoured; a value WITHOUT an offset
 * is interpreted as UTC — never as the server's local time — so the meaning
 * does not depend on where the server runs. Returns null for empty/invalid.
 */
export function parsePremiereAt(raw: string): string | null {
  const s = (raw || "").trim();
  if (!s) return null;
  const hasTz = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(s);
  const iso = hasTz ? s : `${s.replace(" ", "T")}Z`;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  return new Date(t).toISOString();
}

/** True while a video's premiere is still in the future (playback/comments gated). */
export function isPremiereScheduled(v: { premiere_at?: string | null }): boolean {
  if (!v.premiere_at) return false;
  const t = new Date(v.premiere_at).getTime();
  return !Number.isNaN(t) && Date.now() < t;
}

export type ChannelLink = { label: string; url: string };
export function parseLinks(raw: string | undefined | null): ChannelLink[] {
  try {
    const j = JSON.parse(raw || "[]") as unknown;
    if (!Array.isArray(j)) return [];
    return j
      .filter((x): x is ChannelLink => !!x && typeof x === "object" && typeof (x as ChannelLink).url === "string")
      .map((x) => ({ label: String(x.label || x.url).slice(0, 50), url: String(x.url).slice(0, 500) }))
      .filter((x) => /^https?:\/\//.test(x.url))
      .slice(0, 8);
  } catch { return []; }
}
export function parseTags(raw: string | undefined | null): string[] {
  return (raw || "").split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20);
}
export interface StreamRow {
  id: number; channel_id: number; video_id: number | null; title: string; description: string;
  category: string; key_hash: string; status: string; started_at: string | null;
  ended_at: string | null; created_at: string;
}

export function publicChannel(c: ChannelRow) {
  const db = getDb();
  const subs = db.prepare("SELECT COUNT(*) AS n FROM subscriptions WHERE channel_id = ?").get(c.id) as { n: number };
  const vids = db.prepare("SELECT COUNT(*) AS n FROM videos WHERE channel_id = ?").get(c.id) as { n: number };
  return {
    id: c.id, handle: c.handle, name: c.name, bio: c.bio, color: c.color,
    subscribers: subs.n, videoCount: vids.n, createdAt: c.created_at,
    links: parseLinks(c.links),
  };
}

export interface ModelPostRow {
  id: number; channel_id: number; name: string; url: string; summary: string; kind: string; created_at: string;
  handle?: string; ch_name?: string; color?: string;
}

export function publicModelPost(p: ModelPostRow) {
  return {
    id: p.id, name: p.name, url: p.url, summary: p.summary, kind: p.kind, createdAt: p.created_at,
    channel: p.handle ? { handle: p.handle, name: p.ch_name || p.handle, color: p.color || "#888" } : null,
  };
}

export function listModelPosts(limit = 50) {
  const db = getDb();
  const rows = db.prepare(`
    SELECT m.*, c.handle AS handle, c.name AS ch_name, c.color AS color
    FROM model_posts m JOIN channels c ON c.id = m.channel_id
    ORDER BY m.id DESC LIMIT ?`).all(limit) as unknown as ModelPostRow[];
  return rows.map(publicModelPost);
}

export interface ProcessingStatus {
  jobId: number;
  status: "queued" | "running" | "error";
  step: string | null;
}

/**
 * Background post-processing status for a video (compression /
 * transcription / haas, see lib/processQueue.ts). Returns null when
 * there is nothing pending — no job, or the latest job finished — so
 * clients can simply show a "processing" badge while this is non-null.
 */
export function processingFor(videoId: number): ProcessingStatus | null {
  try {
    const db = getDb();
    const job = db.prepare(
      "SELECT id, status, step FROM process_jobs WHERE video_id = ? ORDER BY id DESC LIMIT 1",
    ).get(videoId) as { id: number; status: string; step: string | null } | undefined;
    if (!job || job.status === "done") return null;
    if (job.status !== "queued" && job.status !== "running" && job.status !== "error") return null;
    return { jobId: job.id, status: job.status, step: job.step };
  } catch {
    // process_jobs may not exist yet on a fresh install.
    return null;
  }
}

export function publicVideo(v: VideoRow) {
  const db = getDb();
  const ch = db.prepare("SELECT * FROM channels WHERE id = ?").get(v.channel_id) as unknown as ChannelRow;
  const likes = db.prepare("SELECT COUNT(*) AS n FROM likes WHERE video_id = ?").get(v.id) as { n: number };
  const dislikes = db.prepare("SELECT COUNT(*) AS n FROM dislikes WHERE video_id = ?").get(v.id) as { n: number };
  const comments = db.prepare("SELECT COUNT(*) AS n FROM comments WHERE video_id = ?").get(v.id) as { n: number };
  let url = `/media/${v.filename}`;
  let live: { streamId: number; status: string; startedAt: string | null; viewers: number } | null = null;
  if (v.kind === "live") {
    const s = db.prepare("SELECT * FROM streams WHERE video_id = ?").get(v.id) as unknown as StreamRow | undefined;
    if (s) {
      url = `/media/live/${s.id}/index.m3u8`;
      live = { streamId: s.id, status: s.status, startedAt: s.started_at, viewers: viewerCount(v.id) };
    }
  }
  return {
    id: v.id, title: v.title, description: v.description,
    url,
    urlLow: v.filename_low ? `/media/${v.filename_low}` : null,
    urlOriginal: v.filename_orig ? `/media/${v.filename_orig}` : null,
    origWidth: v.orig_width || 0, origHeight: v.orig_height || 0,
    thumbnail: v.thumb ? `/media/${v.thumb}` : null,
    subtitle: v.subtitle ? `/media/${v.subtitle}` : null,
    subtitleAuto: !!v.subtitle_auto,
    hasSubtitles: !!v.subtitle,
    // Subtitle state (display only; publication is never gated on
    // subtitles): attached = uploader/client-side subtitle, auto =
    // server-generated (legacy or one-off backfill), none = no
    // subtitle, pending / processing = backfill job in flight,
    // no_speech = no detectable speech, failed = generation failed.
    subtitleState: (v.subtitle_state as string | null) || (v.subtitle ? (v.subtitle_auto ? "auto" : "attached") : "none"),
    transcriptUrl: v.transcript ? `/media/${v.transcript}` : null,
    duration: v.duration, width: v.width, height: v.height,
    kind: v.kind, views: v.views, likes: likes.n, dislikes: dislikes.n, commentCount: comments.n,
    category: v.category || "",
    language: detectLanguage(v.title, v.description),
    game: v.game || "",
    tags: parseTags(v.tags),
    audioSource: v.audio_source || "",
    downloadable: (v.downloadable ?? 1) !== 0,
    ageRestricted: (v.age_restricted ?? 0) !== 0,
    sponsored: (v.sponsored ?? 0) !== 0,
    sponsoredLabel: v.sponsored_label || "",
    collaborators: (() => {
      const handles = parseCollaborators(v.collaborators);
      if (!handles.length) return [];
      const rows = db.prepare(`SELECT * FROM channels WHERE handle IN (${handles.map(() => "?").join(",")})`).all(...handles) as unknown as ChannelRow[];
      const byHandle = new Map(rows.map((r) => [r.handle, r]));
      return handles.map((h) => byHandle.get(h)).filter(Boolean).map((c) => ({ handle: (c as ChannelRow).handle, name: (c as ChannelRow).name, color: (c as ChannelRow).color }));
    })(),
    processing: processingFor(v.id),
    visibility: v.visibility === "unlisted" ? "unlisted" : "public",
    publishAt: v.publish_at || null,
    publishScheduled: isPublishScheduled(v),
    moderation: v.moderation || "ok",
    cards: getVideoCards(v.id).map((c) => ({ id: c.id, atSec: c.at_sec, title: c.title, url: c.url, targetVideoId: c.target_video_id })),
    quizzes: getVideoQuizzes(v.id).map((q) => ({ id: q.id, atSec: q.at_sec, question: q.question, choices: (() => { try { const j = JSON.parse(q.choices) as unknown; return Array.isArray(j) ? j.map(String) : []; } catch { return []; } })(), answerIndex: q.answer_index })),
    premiereAt: v.premiere_at || null,
    premiere: (() => {
      if (!v.premiere_at) return null;
      const atMs = new Date(v.premiere_at).getTime();
      if (Number.isNaN(atMs)) return null;
      const now = Date.now();
      const state = now < atMs ? "scheduled" : now < atMs + Math.max(v.duration || 0, 600) * 1000 ? "live" : "done";
      return { at: v.premiere_at, state } as { at: string; state: "scheduled" | "live" | "done" };
    })(),
    live,
    channel: ch ? publicChannel(ch) : null, createdAt: v.created_at,
  };
}
