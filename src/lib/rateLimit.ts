import getDb from "./db";

/**
 * Fixed-window rate limiter persisted in SQLite (same model as musetter's
 * register limits). Every call counts as one hit. Returns the seconds to
 * wait when the hit exceeds `max` within the window, otherwise null.
 * Set RATE_LIMIT_ENABLED=false to disable (same switch as musetter).
 */
export function hitRateLimit(key: string, max: number, windowMs: number): number | null {
  if (process.env.RATE_LIMIT_ENABLED === "false") return null;
  const db = getDb();
  db.exec(`CREATE TABLE IF NOT EXISTS rate_limits (
    key TEXT PRIMARY KEY, count INTEGER NOT NULL, reset INTEGER NOT NULL
  )`);
  const now = Date.now();
  const row = db.prepare("SELECT count, reset FROM rate_limits WHERE key = ?").get(key) as
    | { count: number; reset: number }
    | undefined;
  if (!row || now > row.reset) {
    db.prepare("INSERT OR REPLACE INTO rate_limits (key, count, reset) VALUES (?, 1, ?)").run(key, now + windowMs);
    return null;
  }
  const count = row.count + 1;
  db.prepare("UPDATE rate_limits SET count = ? WHERE key = ?").run(count, key);
  if (count > max) return Math.max(1, Math.ceil((row.reset - now) / 1000));
  return null;
}

/** Client IP behind Cloudflare (cf-connecting-ip), falling back to XFF. */
export function clientIp(req: Request): string {
  for (const name of ["cf-connecting-ip", "x-forwarded-for"]) {
    const v = req.headers.get(name);
    if (v) {
      const first = v.split(",")[0].trim();
      if (first) return first;
    }
  }
  return "unknown";
}
