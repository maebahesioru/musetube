import getDb from "@/lib/db";
export const runtime = "nodejs";

/** Search suggestions: matching video titles, games, tags and channel names. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") || "").trim();
  if (!q) return Response.json({ suggestions: [] });
  const db = getDb();
  const like = `%${q}%`;
  const vis = " AND moderation = 'ok' AND visibility = 'public' AND (publish_at IS NULL OR publish_at <= strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))";
  const titles = db.prepare(
    `SELECT DISTINCT title AS text, 'video' AS kind FROM videos WHERE title LIKE ?${vis} ORDER BY views DESC LIMIT 6`
  ).all(like) as unknown as { text: string; kind: string }[];
  const games = db.prepare(
    `SELECT DISTINCT game AS text, 'game' AS kind FROM videos WHERE game != '' AND game LIKE ?${vis} LIMIT 3`
  ).all(like) as unknown as { text: string; kind: string }[];
  const channels = db.prepare(
    "SELECT DISTINCT name AS text, 'channel' AS kind FROM channels WHERE name LIKE ? OR handle LIKE ? LIMIT 3"
  ).all(like, like) as unknown as { text: string; kind: string }[];
  const seen = new Set<string>();
  const suggestions: { text: string; kind: string }[] = [];
  for (const s of [...titles, ...games, ...channels]) {
    const key = s.text.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    suggestions.push(s);
  }
  // The raw query itself is always a valid suggestion target.
  return Response.json({ suggestions: suggestions.slice(0, 10), query: q });
}
