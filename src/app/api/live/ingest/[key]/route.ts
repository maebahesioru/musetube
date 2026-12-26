import { findStreamByKey, startIngest, isIngesting } from "@/lib/live";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Live ingest endpoint. The stream key in the path is the credential
 * (like an RTMP stream key). Push an MPEG-TS stream as the request body:
 *   ffmpeg -re -i input.mp4 -c:v libx264 -c:a aac -f mpegts <this URL>
 * The stream is live while the request body is streaming; when the push
 * ends, the recording is archived as a normal video.
 */
async function handle(req: Request, params: Promise<{ key: string }>) {
  const { key } = await params;
  const stream = findStreamByKey(decodeURIComponent(key));
  if (!stream) return new Response("stream not found", { status: 404 });
  if (stream.status === "ended") return new Response("stream already ended", { status: 410 });
  if (isIngesting(stream.id)) return new Response("stream is already ingesting", { status: 409 });
  if (!req.body) return new Response("request body (MPEG-TS stream) required", { status: 400 });
  try {
    await startIngest(stream, req.body);
  } catch (e) {
    return new Response(`ingest failed: ${e instanceof Error ? e.message : String(e)}`, { status: 500 });
  }
  return new Response("ok", { status: 200 });
}

export async function POST(req: Request, ctx: { params: Promise<{ key: string }> }) {
  return handle(req, ctx.params);
}
export async function PUT(req: Request, ctx: { params: Promise<{ key: string }> }) {
  return handle(req, ctx.params);
}
