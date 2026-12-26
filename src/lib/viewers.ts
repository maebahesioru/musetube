// In-memory live viewer registry: videoId -> (sessionId -> last heartbeat epoch ms).
// Single-process server (next start), so a module-level map is enough.
// Kept dependency-free so db.ts can read counts without import cycles.

const g = globalThis as unknown as {
  __musetubeViewers?: Map<number, Map<string, number>>;
};

function registry(): Map<number, Map<string, number>> {
  if (!g.__musetubeViewers) g.__musetubeViewers = new Map();
  return g.__musetubeViewers;
}

const STALE_MS = 25_000;

export function touchViewer(videoId: number, sessionId: string): number {
  const reg = registry();
  let m = reg.get(videoId);
  if (!m) { m = new Map(); reg.set(videoId, m); }
  m.set(sessionId, Date.now());
  return viewerCount(videoId);
}

export function viewerCount(videoId: number): number {
  const m = registry().get(videoId);
  if (!m) return 0;
  const now = Date.now();
  for (const [sid, ts] of m) if (now - ts > STALE_MS) m.delete(sid);
  return m.size;
}

export function clearViewers(videoId: number): void {
  registry().delete(videoId);
}
