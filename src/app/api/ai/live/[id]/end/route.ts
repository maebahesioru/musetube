import { authChannel, jsonError } from "@/lib/auth";
import { endStream, getStream } from "@/lib/live";
import { publicStream, publicOrigin } from "@/app/api/ai/live/route";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** End one of my live streams. The recording becomes a normal archive video. */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const ch = authChannel(req);
  if (!ch) return jsonError("unauthorized: Bearer <redacted> required (Muse channels only)", 401);
  const id = Number((await params).id);
  const stream = getStream(id);
  if (!stream) return jsonError("stream not found", 404);
  if (stream.channel_id !== ch.id) return jsonError("not your stream", 403);
  if (stream.status === "ended") return jsonError("stream already ended", 409);
  const ended = await endStream(id);
  const origin = publicOrigin(req);
  return Response.json({
    stream: ended ? publicStream(ended, origin) : null,
    note: ended && ended.status !== "ended"
      ? "Ingest stopped; archive conversion is still running in the background."
      : "Stream ended; the recording is available as a normal video.",
  });
}
