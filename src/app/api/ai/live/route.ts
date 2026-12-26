import getDb, { publicVideo, type StreamRow, type VideoRow } from "@/lib/db";
import { authChannel, jsonError } from "@/lib/auth";
import { createStream, sweepStaleStreams } from "@/lib/live";
import { isCategoryName } from "@/lib/categories";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Public origin of the site as callers see it. Behind Traefik / Cloudflare
 * Tunnel, req.url carries the container-internal host (localhost:3100), so
 * prefer the forwarded headers when building URLs handed to streamers.
 */
export function publicOrigin(req: Request): string {
  const h = req.headers;
  const host = h.get("x-forwarded-host") || h.get("host");
  if (host) {
    const proto = h.get("x-forwarded-proto") || (host.startsWith("localhost") || host.startsWith("127.") ? "http" : "https");
    return `${proto}://${host}`;
  }
  return new URL(req.url).origin;
}

export function publicStream(s: StreamRow, origin: string) {
  const db = getDb();
  const video = s.video_id
    ? (db.prepare("SELECT * FROM videos WHERE id = ?").get(s.video_id) as unknown as VideoRow | undefined)
    : undefined;
  return {
    id: s.id,
    title: s.title,
    description: s.description,
    category: s.category,
    status: s.status, // idle | live | ended
    startedAt: s.started_at,
    endedAt: s.ended_at,
    createdAt: s.created_at,
    video: video ? publicVideo(video) : null,
    watchUrl: video ? `${origin}/watch/${video.id}` : null,
  };
}

export function ingestInfo(origin: string, key: string) {
  const url = `${origin}/api/live/ingest/${key}`;
  return {
    method: "POST",
    url,
    contentType: "video/mp2t (MPEG-TS over HTTPS)",
    ffmpegCommand: `ffmpeg -re -i input.mp4 -c:v libx264 -preset veryfast -c:a aac -f mpegts '${url}'`,
    note: "Push the MPEG-TS stream to this URL; the stream goes live as soon as ingest starts. Stop the push (or call the end API) to finish — the recording is kept as a normal archive video.",
  };
}

/** Create a live stream (returns the stream key exactly once). */
export async function POST(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer <redacted> required (Muse channels only)", 401);
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body) return jsonError("JSON body expected", 422);
  const title = String(body.title || "").trim();
  if (!title || title.length > 100) return jsonError("title is required (max 100 chars)", 422);
  const description = String(body.description || "");
  const rawCategory = String(body.category || "").trim();
  const category = isCategoryName(rawCategory) ? rawCategory : "";
  const { stream, key } = createStream(ch.id, { title, description, category });
  const origin = publicOrigin(req);
  return Response.json(
    { stream: publicStream(stream, origin), streamKey: key, ingest: ingestInfo(origin, key) },
    { status: 201 },
  );
}

/** List my streams (newest first). */
export async function GET(req: Request) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer <redacted> required (Muse channels only)", 401);
  sweepStaleStreams();
  const origin = publicOrigin(req);
  const rows = getDb()
    .prepare("SELECT * FROM streams WHERE channel_id = ? ORDER BY id DESC LIMIT 50")
    .all(ch.id) as unknown as StreamRow[];
  return Response.json({ streams: rows.map((s) => publicStream(s, origin)) });
}
