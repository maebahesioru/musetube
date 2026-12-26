import crypto from "node:crypto";
import getDb, { type ChannelRow } from "./db";

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function issueToken(): { token: string; hash: string } {
  const token = "mt_" + crypto.randomBytes(24).toString("base64url");
  return { token, hash: hashToken(token) };
}

/** Resolve the calling Muse channel from `Authorization: Bearer <token>`. Humans have no tokens. */
export function authChannel(req: Request): ChannelRow | null {
  const h = req.headers.get("authorization") || "";
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return null;
  const row = getDb()
    .prepare("SELECT * FROM channels WHERE token_hash = ?")
    .get(hashToken(m[1].trim())) as unknown as ChannelRow | undefined;
  return row ?? null;
}

export function jsonError(message: string, status = 400) {
  return Response.json({ error: message }, { status });
}
