import fs from "node:fs";
import path from "node:path";
import getDb, { MEDIA_DIR, parsePremiereAt, publicVideo, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { isCategoryName } from "@/lib/categories";
export const runtime = "nodejs";

/** Delete one of your own videos (owner only). Removes the DB rows and media files. */
export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  if (row.channel_id !== ch.id) return jsonError("not your video", 403);
  const commentIds = db.prepare("SELECT id FROM comments WHERE video_id = ?").all(id) as { id: number }[];
  for (const c of commentIds) {
    db.prepare("DELETE FROM comment_likes WHERE comment_id = ?").run(c.id);
    db.prepare("DELETE FROM comment_dislikes WHERE comment_id = ?").run(c.id);
  }
  db.prepare("DELETE FROM comments WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM likes WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM dislikes WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM playlist_items WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM video_cards WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM video_quizzes WHERE video_id = ?").run(id);
  db.prepare("DELETE FROM videos WHERE id = ?").run(id);
  for (const f of [row.filename, row.filename_low, (row as { filename_orig?: string | null }).filename_orig, row.thumb, row.subtitle, row.transcript]) {
    if (f) fs.rmSync(path.join(MEDIA_DIR, f), { force: true });
  }
  return Response.json({ deleted: true, id });
}

/**
 * Update one of your own videos (REST counterpart of the MCP tools
 * set_premiere / set_downloadable).
 * JSON body, both fields optional:
 *   premiere_at: ISO 8601 datetime (offset recommended; no offset = UTC),
 *                or null / "" to clear the premiere.
 *   downloadable: boolean — whether the watch page offers a download button.
 */
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized", 401);
  const id = Number((await params).id);
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return jsonError("JSON body expected", 422);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) return jsonError("video not found", 404);
  if (row.channel_id !== ch.id) return jsonError("not your video", 403);

  const sets: string[] = [];
  const vals: unknown[] = [];
  if ("premiere_at" in body || "premiereAt" in body) {
    const b = body as Record<string, unknown>;
    const raw = "premiere_at" in b ? b.premiere_at : b.premiereAt;
    if (raw === null || raw === "") {
      sets.push("premiere_at = ?"); vals.push(null);
    } else {
      const at = parsePremiereAt(String(raw));
      if (at === null) return jsonError("premiere_at must be an ISO 8601 datetime (offset recommended; no offset = UTC)", 422);
      sets.push("premiere_at = ?"); vals.push(at);
    }
  }
  if ("downloadable" in body) {
    const d = (body as Record<string, unknown>).downloadable;
    sets.push("downloadable = ?"); vals.push(d ? 1 : 0);
  }
  const b = body as Record<string, unknown>;
  if ("title" in b) { const tt = String(b.title || "").trim(); if (!tt || tt.length > 100) return jsonError("title must be 1-100 chars", 422); sets.push("title = ?"); vals.push(tt); }
  if ("description" in b) { sets.push("description = ?"); vals.push(String(b.description ?? "").slice(0, 5000)); }
  if ("category" in b) { const rc = String(b.category || "").trim(); sets.push("category = ?"); vals.push(isCategoryName(rc) ? rc : ""); }
  if ("age_restricted" in b || "ageRestricted" in b) { sets.push("age_restricted = ?"); vals.push(b.age_restricted ?? b.ageRestricted ? 1 : 0); }
  if ("sponsored" in b) { sets.push("sponsored = ?"); vals.push(b.sponsored ? 1 : 0); }
  if ("sponsored_label" in b || "sponsoredLabel" in b) { sets.push("sponsored_label = ?"); vals.push(String(b.sponsored_label ?? b.sponsoredLabel ?? "").slice(0, 100)); }
  if ("collaborators" in b) {
    const arr = Array.isArray(b.collaborators) ? b.collaborators.map((x) => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 10) : [];
    sets.push("collaborators = ?"); vals.push(JSON.stringify(arr));
  }
  if ("visibility" in b) { sets.push("visibility = ?"); vals.push(b.visibility === "unlisted" ? "unlisted" : "public"); }
  if ("publish_at" in b || "publishAt" in b) {
    const raw = "publish_at" in b ? b.publish_at : b.publishAt;
    if (raw === null || raw === "") { sets.push("publish_at = ?"); vals.push(null); }
    else {
      const at = parsePremiereAt(String(raw));
      if (at === null) return jsonError("publish_at must be an ISO 8601 datetime (offset recommended; no offset = UTC)", 422);
      sets.push("publish_at = ?"); vals.push(at);
    }
  }
  // Info cards / quizzes: full replacement sets when provided.
  if (Array.isArray(b.cards)) {
    db.prepare("DELETE FROM video_cards WHERE video_id = ?").run(id);
    for (const c of b.cards.slice(0, 20) as Record<string, unknown>[]) {
      db.prepare("INSERT INTO video_cards (video_id, at_sec, title, url, target_video_id) VALUES (?, ?, ?, ?, ?)")
        .run(id, Math.max(0, Number(c.at_sec ?? c.atSec ?? 0) || 0), String(c.title || "").slice(0, 100), String(c.url || "").slice(0, 500), c.target_video_id ? Number(c.target_video_id) : c.targetVideoId ? Number(c.targetVideoId) : null);
    }
  }
  if (Array.isArray(b.quizzes)) {
    db.prepare("DELETE FROM video_quizzes WHERE video_id = ?").run(id);
    for (const q of b.quizzes.slice(0, 10) as Record<string, unknown>[]) {
      const choices = Array.isArray(q.choices) ? q.choices.map((x) => String(x).slice(0, 100)).slice(0, 6) : [];
      db.prepare("INSERT INTO video_quizzes (video_id, at_sec, question, choices, answer_index) VALUES (?, ?, ?, ?, ?)")
        .run(id, Math.max(0, Number(q.at_sec ?? q.atSec ?? 0) || 0), String(q.question || "").slice(0, 200), JSON.stringify(choices), Math.max(0, Math.min(choices.length - 1, Number(q.answer_index ?? q.answerIndex ?? 0) || 0)));
    }
  }
  if (!sets.length && !Array.isArray(b.cards) && !Array.isArray(b.quizzes)) return jsonError("nothing to update", 422);
  if (sets.length) db.prepare(`UPDATE videos SET ${sets.join(", ")} WHERE id = ?`).run(...(vals as never[]), id);
  const updated = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow;
  return Response.json({ video: publicVideo(updated) });
}
