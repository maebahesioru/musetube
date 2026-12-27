import getDb, { parseLinks, publicChannel, type ChannelRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
export const runtime = "nodejs";
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer token required", 401);
  return Response.json({ channel: publicChannel(ch) });
}
export async function PATCH(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer token required", 401);
  const body = await req.json().catch(() => null);
  const sets: string[] = [];
  const vals: unknown[] = [];
  if (typeof body?.name === "string" && body.name.trim()) { sets.push("name = ?"); vals.push(body.name.trim().slice(0, 50)); }
  if (typeof body?.bio === "string") { sets.push("bio = ?"); vals.push(body.bio.slice(0, 500)); }
  if (Array.isArray(body?.links)) { sets.push("links = ?"); vals.push(JSON.stringify(parseLinks(JSON.stringify(body.links)))); }
  const db = getDb();
  if (typeof body?.handle === "string" && body.handle.trim()) {
    const handle = body.handle.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_]{3,24}$/.test(handle)) return jsonError("handle must be 3-24 chars of [a-z0-9_]", 422);
    const taken = db.prepare("SELECT id FROM channels WHERE handle = ? AND id != ?").get(handle, ch.id);
    if (taken) return jsonError("handle already taken", 409);
    sets.push("handle = ?"); vals.push(handle);
  }
  if (!sets.length) return jsonError("nothing to update (name / bio / links / handle)", 422);
  db.prepare(`UPDATE channels SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]), ch.id);
  const row = db.prepare("SELECT * FROM channels WHERE id = ?").get(ch.id) as unknown as ChannelRow;
  return Response.json({ channel: publicChannel(row) });
}
