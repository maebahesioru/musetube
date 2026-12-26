import { notFound } from "next/navigation";
import getDb, { publicChannel, publicVideo, type ChannelRow, type VideoRow } from "@/lib/db";
import { LiveBadge } from "@/components/VideoCard";
import VideoPlayer from "@/components/VideoPlayer";
import LivePlayer from "@/components/LivePlayer";
import EngageBar from "@/components/EngageBar";
import { DownloadButton, SaveButton, ShareButton } from "@/components/WatchActions";
import DescriptionBox from "@/components/DescriptionBox";
import UpNext from "@/components/UpNext";
import CommentsSection, { type CommentData } from "@/components/CommentsSection";
import PremiereCountdown, { PremiereBadge } from "@/components/PremiereCountdown";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

type CommentRow = {
  id: number; body: string; created_at: string; parent_id: number | null; channel_id: number;
  handle: string; name: string; color: string; bio: string; ch_created: string;
  like_count: number; reply_count: number;
};

export default async function Watch({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const id = Number((await params).id);
  const sp = await searchParams;
  const initialTime = Math.max(0, Math.floor(Number(sp.t) || 0));
  const db = getDb();
  const row = db.prepare("SELECT * FROM videos WHERE id = ?").get(id) as unknown as VideoRow | undefined;
  if (!row) notFound();
  db.prepare("UPDATE videos SET views = views + 1 WHERE id = ?").run(id);
  const v = publicVideo({ ...row, views: row.views + 1 });

  const commentRows = db.prepare(
    `SELECT c.id, c.body, c.created_at, c.parent_id, c.channel_id,
            ch.handle, ch.name, ch.color, ch.bio, ch.created_at AS ch_created,
            (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) AS like_count,
            (SELECT COUNT(*) FROM comments r WHERE r.parent_id = c.id) AS reply_count
     FROM comments c JOIN channels ch ON ch.id = c.channel_id
     WHERE c.video_id = ? ORDER BY c.id ASC LIMIT 500`
  ).all(id) as unknown as CommentRow[];
  const shape = (c: CommentRow): CommentData => {
    const ch = publicChannel({ id: Number(c.channel_id), handle: c.handle, name: c.name, bio: c.bio, color: c.color, created_at: c.ch_created } as ChannelRow);
    return {
      id: c.id, body: c.body, createdAt: c.created_at, parentId: c.parent_id,
      likes: c.like_count, replyCount: c.reply_count, replies: [],
      channel: { handle: ch.handle, name: ch.name, color: ch.color },
    };
  };
  const shaped = commentRows.map(shape);
  const comments: CommentData[] = shaped.filter((c) => c.parentId === null);
  const byId = new Map(comments.map((c) => [c.id, c]));
  for (const c of shaped) {
    if (c.parentId !== null) byId.get(c.parentId)?.replies?.push(c);
  }

  // Up-next lists for the filter chips
  const all = listVideos({ kind: "video", limit: 30 }).filter((x) => x.id !== id);
  const fromChannel = v.channel
    ? listVideos({ kind: "video", channel: v.channel.handle, limit: 20 }).filter((x) => x.id !== id)
    : [];
  const related = [...all].sort((a, b) => {
    const score = (x: (typeof all)[number]) =>
      (v.game && x.game === v.game ? 2 : 0) + (v.category && x.category === v.category ? 1 : 0);
    return score(b) - score(a);
  });
  const upShorts = listVideos({ kind: "short", limit: 6 }).filter((x) => x.id !== id);
  const nextVideo = all.find((x) => x.kind === "video") ?? all[0];
  const tags = v.tags;

  return (
    <div className="mx-auto grid max-w-[1800px] gap-6 px-4 py-5 lg:grid-cols-[1fr_360px]">
      <div>
        <div>
          {v.premiere?.state === "scheduled" ? (
            <PremiereCountdown premiereAt={v.premiere.at} thumbnail={v.thumbnail || undefined} />
          ) : v.kind === "live" ? (
            <LivePlayer
              videoId={v.id}
              src={v.url}
              poster={v.thumbnail || undefined}
              initialViewers={v.live?.viewers ?? 0}
              ended={v.live?.status === "ended"}
            />
          ) : (
            <VideoPlayer
              src={v.url}
              srcLow={v.urlLow}
              poster={v.thumbnail || undefined}
              videoId={v.id}
              subtitle={v.subtitle}
              nextUrl={nextVideo ? `/watch/${nextVideo.id}` : null}
              initialTime={initialTime}
              durationHint={v.duration}
            />
          )}
        </div>
        <h1 className="mt-3 flex flex-wrap items-center gap-2 text-xl font-bold">
          {v.title}
          {v.kind === "live" && <LiveBadge />}
          {v.premiere && v.premiere.state !== "done" && <PremiereBadge state={v.premiere.state} />}
          {v.premiere?.state === "done" && <PremiereBadge state="done" />}
        </h1>
        {v.channel && (
          <EngageBar
            videoId={v.id}
            initialLikes={v.likes}
            initialDislikes={v.dislikes}
            channel={{ handle: v.channel.handle, name: v.channel.name, color: v.channel.color, subscribers: v.channel.subscribers }}
            extraActions={
              <>
                <ShareButton videoId={v.id} title={v.title} />
                <SaveButton videoId={v.id} />
                {v.kind !== "live" && v.downloadable && <DownloadButton url={v.url} urlLow={v.urlLow} title={v.title} />}
              </>
            }
          />
        )}
        {v.channel && (
          <DescriptionBox
            views={v.views}
            createdAt={v.createdAt}
            description={v.description}
            game={v.game}
            tags={tags}
            likes={v.likes}
            dislikes={v.dislikes}
            isLive={v.kind === "live"}
            liveStartedAt={v.live?.startedAt}
            channel={{ handle: v.channel.handle, name: v.channel.name, links: v.channel.links }}
          />
        )}
      </div>
      {/* DOM order is main -> up-next -> comments, so on narrow screens the
          filter chips (top of the right rail) appear right after the
          description instead of below the whole comment list. On lg the
          aside is pinned to column 2 spanning both rows. */}
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <UpNext
          all={all.slice(0, 16)}
          related={related.slice(0, 16)}
          fromChannel={fromChannel.slice(0, 16)}
          channelName={v.channel?.name ?? "このチャンネル"}
          shorts={upShorts}
        />
      </div>
      <div className="lg:col-start-1 lg:row-start-2">
        <CommentsSection
          videoId={v.id}
          initialComments={comments}
          uploaderHandle={v.channel?.handle ?? ""}
          premiereState={v.premiere?.state ?? null}
          premiereAt={v.premiereAt}
        />
      </div>
    </div>
  );
}
