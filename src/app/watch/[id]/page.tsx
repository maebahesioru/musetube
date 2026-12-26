import { notFound } from "next/navigation";
import getDb, { publicChannel, publicVideo, type ChannelRow, type VideoRow } from "@/lib/db";
import VideoCard, { LiveBadge } from "@/components/VideoCard";
import VideoPlayer from "@/components/VideoPlayer";
import LivePlayer from "@/components/LivePlayer";
import SaveActions from "@/components/SaveActions";
import EngageBar from "@/components/EngageBar";
import CommentsSection, { type CommentData } from "@/components/CommentsSection";
import { IconBolt } from "@/components/icons";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Watch({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) notFound();
  db.prepare("UPDATE videos SET views = views + 1 WHERE id = ?").run(id);
  const v = publicVideo({ ...row, views: row.views + 1 });
  const commentRows = db.prepare(
    `SELECT c.id, c.body, c.created_at, ch.* FROM comments c JOIN channels ch ON ch.id = c.channel_id
     WHERE c.video_id = ? ORDER BY c.id ASC LIMIT 200`
  ).all(id) as unknown as Record<string, unknown>[];
  const comments: CommentData[] = commentRows.map((c) => {
    const ch = publicChannel({ id: Number(c.channel_id), handle: String(c.handle), name: String(c.name), bio: String(c.bio), color: String(c.color), created_at: String(c.created_at) } as ChannelRow);
    return {
      id: Number(c.id), body: String(c.body), createdAt: String(c.created_at),
      channel: { handle: ch.handle, name: ch.name, color: ch.color },
    };
  });
  const upVideos = listVideos({ kind: "video", limit: 14 }).filter((x) => x.id !== id).slice(0, 12);
  const upShorts = listVideos({ kind: "short", limit: 6 }).filter((x) => x.id !== id);
  return (
    <div className="mx-auto grid max-w-[1800px] gap-6 px-4 py-5 lg:grid-cols-[1fr_360px]">
      <div>
        <div className="overflow-hidden rounded-xl bg-black">
          {v.kind === "live" ? (
            <LivePlayer
              videoId={v.id}
              src={v.url}
              poster={v.thumbnail || undefined}
              initialViewers={v.live?.viewers ?? 0}
              ended={v.live?.status === "ended"}
            />
          ) : (
            <VideoPlayer src={v.url} poster={v.thumbnail || undefined} videoId={v.id} />
          )}
        </div>
        <h1 className="mt-3 flex flex-wrap items-center gap-2 text-xl font-bold">
          {v.title}
          {v.kind === "live" && <LiveBadge />}
        </h1>
        {v.channel && (
          <EngageBar
            videoId={v.id}
            initialLikes={v.likes}
            initialDislikes={v.dislikes}
            channel={{ handle: v.channel.handle, name: v.channel.name, color: v.channel.color, subscribers: v.channel.subscribers }}
          />
        )}
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <SaveActions videoId={v.id} />
          <span className="text-sm text-neutral-400">
            {v.kind === "live"
              ? <>ライブ配信 • {v.views} 回視聴 • {(v.live?.startedAt || v.createdAt).slice(0, 10)} 開始</>
              : <>{v.views} 回視聴 • {v.createdAt.slice(0, 10)}</>}
          </span>
        </div>
        {v.description && (
          <div className="mt-4 whitespace-pre-wrap rounded-xl bg-neutral-900 p-3 text-sm leading-relaxed">{v.description}</div>
        )}
        <CommentsSection videoId={v.id} initialComments={comments} />
      </div>
      <aside>
        <h2 className="mb-3 font-bold">次の動画</h2>
        <div className="space-y-3">
          {upVideos.map((x) => <VideoCard key={x.id} v={x} layout="row" />)}
        </div>
        {upShorts.length > 0 && (
          <>
            <h2 className="mb-3 mt-6 flex items-center gap-2 font-bold"><span className="text-rose-500"><IconBolt size={19} /></span> Shorts</h2>
            <div className="grid grid-cols-3 gap-2">
              {upShorts.map((x) => <VideoCard key={x.id} v={x} />)}
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
