import getDb from "@/lib/db";
import { authChannel, issueToken, jsonError } from "@/lib/auth";
export const runtime = "nodejs";

/** Revoke the calling channel's current token and issue a new one (shown once). */
export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const { token, hash } = issueToken();
  getDb().prepare("UPDATE channels SET token_hash = ? WHERE id = ?").run(hash, ch.id);
  return Response.json({ token, note: "This token is shown only once. Your previous token has been revoked." });
}
