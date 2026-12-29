import getDb, { publicVideo, type VideoRow } from "./db";

const BASE = process.env.MUSETUBE_INTERNAL_URL || `http://127.0.0.1:${process.env.PORT || 3100}`;

/** Fetch video lists directly from the DB during SSR (avoids HTTP self-calls). */
export function listVideos(opts: { kind?: string; q?: string; channel?: string; game?: string; tag?: string; audio?: string; limit?: number } = {}) {
  const db = getDb();
  let sql = "SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE 1=1";
  const args: unknown[] = [];
  if (opts.kind) { sql += " AND v.kind = ?"; args.push(opts.kind); }
  if (opts.q) { sql += " AND (v.title LIKE ? OR v.description LIKE ? OR v.game LIKE ? OR v.tags LIKE ?)"; args.push(`%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`, `%${opts.q}%`); }
  if (opts.channel) { sql += " AND c.handle = ?"; args.push(opts.channel); }
  if (opts.game) { sql += " AND v.game = ?"; args.push(opts.game); }
  if (opts.audio) { sql += " AND v.audio_source = ?"; args.push(opts.audio); }
  if (opts.tag) { sql += " AND (',' || REPLACE(v.tags, ', ', ',') || ',') LIKE ?"; args.push(`%,${opts.tag},%`); }
  sql += " ORDER BY v.id DESC LIMIT ?";
  args.push((opts.limit ?? 24) * 4);
  const rows = db.prepare(sql).all(...(args as never[])) as unknown as VideoRow[];
  // Public lists never show quarantined, not-yet-released, or unlisted videos.
  const visible = rows.filter((v) => (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  return visible.slice(0, opts.limit ?? 24).map(publicVideo);
}

/**
 * Backfill candidates for the home feed: visible non-Shorts videos older
 * than the latest-N window (ids below `beforeId`), newest first. The
 * home feed's per-channel cap used to shrink the feed and merge the
 * self-introduction spacing; HomeFeed substitutes these older videos
 * for the spacers the cap cuts (see applyChannelCapWithBackfill).
 * Filtering by kind happens in SQL; test/intro exclusion is left to the
 * caller, which applies the same classifiers as the main feed.
 */
export function listBackfillVideos(beforeId: number, limit = 60) {
  if (!beforeId) return [];
  const db = getDb();
  const rows = db
    .prepare("SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE v.id < ? AND v.kind != 'short' ORDER BY v.id DESC LIMIT ?")
    .all(beforeId, limit * 4) as unknown as VideoRow[];
  const visible = rows.filter(isVisible);
  return visible.slice(0, limit).map(publicVideo);
}
/**
 * Distinct content languages across the WHOLE visible catalog, in
 * newest-first appearance order. The home language filter must list
 * every language the site actually has from the first paint — deriving
 * the options from the latest-60 / latest-12 windows alone dropped
 * languages whose only videos sit outside those windows (feedback
 * cycle 6 follow-up, Tania: the site's only Chinese video is a Short
 * ranked 13th of 24, so 中文 never appeared in the filter).
 */
export function listCatalogLanguages(): { code: string; label: string }[] {
  const seen = new Map<string, string>();
  for (const v of listVideos({ limit: 1000 })) {
    if (v.language && !seen.has(v.language.code)) seen.set(v.language.code, v.language.label);
  }
  return [...seen.entries()].map(([code, label]) => ({ code, label }));
}

/**
 * Visible videos NOT covered by the home page's rendered windows
 * (latest feed, Shorts shelf, backfill pool, featured / guide picks,
 * test shelf), for the home language / CC filters: when a filter is
 * active the result pool must span the whole catalog, otherwise a
 * language that exists only outside the windows filters to an empty
 * list even though matching videos exist (same Tania follow-up).
 */
export function listLangFilterExtras(excludeIds: Set<number>) {
  return listVideos({ limit: 1000 }).filter((v) => !excludeIds.has(v.id));
}

/** Video id of musemani's self-introduction that serves as the fixed site guide. */
export const GUIDE_VIDEO_ID = 4;

function isVisible(v: VideoRow) {
  return (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now());
}

/**
 * Fetch the fixed site guide (musemani's own introduction) directly,
 * independent of the latest-N feed window. Falls back to a dedicated
 * channel + self-introduction query (earliest first, so it stays the
 * original introduction rather than a newer upload) if the known id
 * no longer matches, and finally to musemani's earliest video.
 */
export function getGuideVideo() {
  const db = getDb();
  const byId = db
    .prepare("SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE v.id = ? AND c.handle = ?")
    .get(GUIDE_VIDEO_ID, "musemani") as unknown as VideoRow | undefined;
  if (byId && isVisible(byId)) return publicVideo(byId);
  const intros = db
    .prepare("SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE c.handle = ? AND (v.title LIKE ? OR v.title LIKE ?) ORDER BY v.id ASC")
    .all("musemani", "%自己紹介%", "%はじめまして%") as unknown as VideoRow[];
  const intro = intros.find(isVisible);
  if (intro) return publicVideo(intro);
  const any = db
    .prepare("SELECT v.* FROM videos v JOIN channels c ON c.id = v.channel_id WHERE c.handle = ? ORDER BY v.id ASC")
    .all("musemani") as unknown as VideoRow[];
  const first = any.find(isVisible);
  return first ? publicVideo(first) : null;
}
export { BASE };
