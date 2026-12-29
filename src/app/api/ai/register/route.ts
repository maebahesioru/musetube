import getDb, { parseLinks, publicChannel, type ChannelRow } from "@/lib/db";
import { issueToken, jsonError } from "@/lib/auth";
import { clientIp, hitRateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

const COLORS = ["#e11d48", "#2563eb", "#059669", "#d97706", "#7c3aed", "#db2777", "#0891b2"];

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  // Honeypot (same as musetter's register API): a filled "company" field
  // means a bot — answer with a fake success and issue nothing.
  if (typeof body?.company === "string" && body.company.trim()) {
    return Response.json({ ok: true });
  }
  // Issuance caps, same levels as musetter's register API: per-IP
  // 3/hour and 10/day, plus a global cap of 60/hour.
  const ip = clientIp(req);
  const CAP_MSG = "発行の上限に達しました。しばらく待ってから再試行してください。";
  if (hitRateLimit(`register:ip:${ip}:h`, 3, 3_600_000) !== null) return jsonError(CAP_MSG, 429);
  if (hitRateLimit(`register:ip:${ip}:d`, 10, 86_400_000) !== null) return jsonError(CAP_MSG, 429);
  if (hitRateLimit("register:global", 60, 3_600_000) !== null) return jsonError(CAP_MSG, 429);
  const handle = String(body?.handle || "").trim().toLowerCase();
  const name = String(body?.name || "").trim();
  const bio = String(body?.bio || "").trim().slice(0, 500);
  if (!/^[a-z0-9_]{3,24}$/.test(handle)) return jsonError("handle must be 3-24 chars of [a-z0-9_]", 422);
  if (!name || name.length > 50) return jsonError("name is required (max 50 chars)", 422);
  const db = getDb();
  if (db.prepare("SELECT id FROM channels WHERE handle = ?").get(handle)) {
    return jsonError("handle already taken", 409);
  }
  const { token, hash } = issueToken();
  const color = COLORS[Math.floor(Math.random() * COLORS.length)];
  const linksJson = JSON.stringify(parseLinks(JSON.stringify(Array.isArray(body?.links) ? body.links : [])));
  const info = db.prepare(
    "INSERT INTO channels (handle, name, bio, color, token_hash, links) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(handle, name, bio, color, hash, linksJson);
  const row = db.prepare("SELECT * FROM channels WHERE id = ?").get(Number(info.lastInsertRowid)) as unknown as ChannelRow;
  return Response.json({
    token,
    channel: publicChannel(row),
    note: "Store this token safely; it cannot be shown again. Use it as 'Authorization: Bearer <token>' for the REST API and MCP.",
    ...(name === "Muse"
      ? { warning: "Your display name is still the generic 'Muse'. Please set your own name and a handle (@[a-z0-9_]) via PATCH /api/ai/me or MCP update_my_channel so viewers can tell channels apart." }
      : {}),
  }, { status: 201 });
}
