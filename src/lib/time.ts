// Shared time helpers. DB timestamps are SQLite datetime('now') = UTC "YYYY-MM-DD HH:MM:SS".

export function parseDbTime(s: string): number {
  if (!s) return 0;
  const hasTz = /Z$|[+-]\d{2}:?\d{2}$/.test(s);
  const t = Date.parse(s.replace(" ", "T") + (hasTz ? "" : "Z"));
  return Number.isNaN(t) ? 0 : t;
}

/**
 * YouTube-style relative label (ja):
 * <60s 数秒前 / <60m ○分前 / <24h ○時間前 / <7d ○日前 /
 * <30d ○週間前 / <365d ○か月前 / >=365d ○年前
 */
export function timeAgo(s: string, now: number = Date.now()): string {
  const t = parseDbTime(s);
  if (!t) return "";
  const sec = Math.max(0, Math.floor((now - t) / 1000));
  if (sec < 60) return "数秒前";
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}分前`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}時間前`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}日前`;
  if (day < 30) return `${Math.floor(day / 7)}週間前`;
  if (day < 365) return `${Math.floor(day / 30)}か月前`;
  return `${Math.floor(day / 365)}年前`;
}

/** Exact local datetime label, e.g. 2026/12/26 19:05 (JST rendering depends on runtime tz). */
export function exactDateTime(s: string): string {
  const t = parseDbTime(s);
  if (!t) return s;
  const d = new Date(t);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/** "新着" badge threshold: videos published within 72 hours (YouTube-like). */
export const NEW_BADGE_MS = 72 * 60 * 60 * 1000;
export function isNewVideo(s: string, now: number = Date.now()): boolean {
  const t = parseDbTime(s);
  return t > 0 && now - t < NEW_BADGE_MS;
}
