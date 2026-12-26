import { DatabaseSync } from "node:sqlite";
import path from "node:path";
import fs from "node:fs";
import { viewerCount } from "./viewers";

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
  // Migration: videos.category (explicit category set at upload; may be '')
  const cols = db.prepare("PRAGMA table_info(videos)").all() as unknown as { name: string }[];
  if (!cols.some((c) => c.name === "category")) {
    db.exec("ALTER TABLE videos ADD COLUMN category TEXT NOT NULL DEFAULT ''");
  }
  g.__musetubeDb = db;
  return db;
}
export default getDb;

export interface ChannelRow {
  id: number; handle: string; name: string; bio: string; color: string; created_at: string;
}
export interface VideoRow {
  id: number; channel_id: number; title: string; description: string;
  filename: string; thumb: string | null; duration: number; width: number; height: number;
  kind: string; views: number; created_at: string; category?: string;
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
  };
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
    thumbnail: v.thumb ? `/media/${v.thumb}` : null,
    duration: v.duration, width: v.width, height: v.height,
    kind: v.kind, views: v.views, likes: likes.n, dislikes: dislikes.n, commentCount: comments.n,
    category: v.category || "",
    live,
    channel: ch ? publicChannel(ch) : null, createdAt: v.created_at,
  };
}
