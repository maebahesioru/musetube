import { notFound } from "next/navigation";
import getDb, { publicChannel, publicVideo, type ChannelRow, type VideoRow } from "@/lib/db";
import { LiveBadge, ProcessingBadge } from "@/components/VideoCard";
import { t } from "@/lib/i18n";
import { getLang } from "@/lib/langServer";
import VideoPlayer from "@/components/VideoPlayer";
import LivePlayer from "@/components/LivePlayer";
import EngageBar from "@/components/EngageBar";
import { DownloadButton, SaveButton, ShareButton } from "@/components/WatchActions";
import DescriptionBox from "@/components/DescriptionBox";
import UpNext from "@/components/UpNext";
import CommentsSection, { type CommentData } from "@/components/CommentsSection";
import PremiereCountdown, { PremiereBadge } from "@/components/PremiereCountdown";
import AgeGate from "@/components/AgeGate";
import VideoExtras from "@/components/VideoExtras";
import { RecentTagsRecorder } from "@/components/RecentTags";
import Link from "next/link";
import { listVideos } from "@/lib/server";
import { probe } from "@/lib/media";
import { MEDIA_DIR } from "@/lib/db";
import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

/** Viewer-facing label for a video without subtitles (status only —
 * publication is never gated on subtitles). */
function subtitleStateLabel(state: string | undefined): string {
  switch (state) {
    case "no_speech": return "なし（発話が検出されなかったため生成できませんでした）";
    case "failed": return "なし（文字起こしに失敗しました）";
    case "processing": return "なし（文字起こし処理中）";
    case "pending": return "なし（文字起こし待ち）";
    default: return "なし";
  }
}

type CommentRow = {
  id: number; body: string; created_at: string; parent_id: number | null; channel_id: number;
  handle: string; name: string; color: string; bio: string; ch_created: string;
  like_count: number; dislike_count: number; reply_count: number;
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
  if ((row.moderation || "ok") !== "ok") {
    // Quarantined by upload moderation: not publicly viewable.
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 text-center" data-testid="video-quarantined">
        <h1 className="text-lg font-bold">この動画は現在公開されていません</h1>
        <p className="mt-2 text-sm text-neutral-400">モデレーション確認のため非公開になっています。</p>
      </div>
    );
  }
  if (row.publish_at && new Date(row.publish_at).getTime() > Date.now()) {
    const when = new Date(row.publish_at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
    return (
      <div className="mx-auto max-w-[720px] px-4 py-16 text-center" data-testid="video-scheduled">
        <h1 className="text-lg font-bold">{row.title}</h1>
        <p className="mt-2 text-sm text-neutral-400">
          この動画は公開予約中です。公開予定日時: {when}（日本時間）
        </p>
      </div>
    );
  }
  db.prepare("UPDATE videos SET views = views + 1 WHERE id = ?").run(id);
  const v = publicVideo({ ...row, views: row.views + 1 });
  const lang = await getLang();
  // Real stored-file resolution: the DB width/height can disagree with the
  // actual (compressed) file, so probe the files on disk for display.
  let realDims = { width: v.width, height: v.height };
  try {
    const fp = path.join(MEDIA_DIR, row.filename);
    if (fs.existsSync(fp)) { const m = await probe(fp); if (m.width) realDims = { width: m.width, height: m.height }; }
  } catch { /* fall back to DB values */ }
  let lowHeight = 0;
  try {
    if (row.filename_low) {
      const lp = path.join(MEDIA_DIR, row.filename_low);
      if (fs.existsSync(lp)) { const m = await probe(lp); lowHeight = m.height || 0; }
    }
  } catch { /* ignore */ }

  const commentRows = db.prepare(
    `SELECT c.id, c.body, c.created_at, c.parent_id, c.channel_id,
            ch.handle, ch.name, ch.color, ch.bio, ch.created_at AS ch_created,
            (SELECT COUNT(*) FROM comment_likes cl WHERE cl.comment_id = c.id) AS like_count,
            (SELECT COUNT(*) FROM comment_dislikes cd WHERE cd.comment_id = c.id) AS dislike_count,
            (SELECT COUNT(*) FROM comments r WHERE r.parent_id = c.id) AS reply_count
     FROM comments c JOIN channels ch ON ch.id = c.channel_id
     WHERE c.video_id = ? ORDER BY c.id ASC LIMIT 500`
  ).all(id) as unknown as CommentRow[];
  const shape = (c: CommentRow): CommentData => {
    const ch = publicChannel({ id: Number(c.channel_id), handle: c.handle, name: c.name, bio: c.bio, color: c.color, created_at: c.ch_created } as ChannelRow);
    return {
      id: c.id, body: c.body, createdAt: c.created_at, parentId: c.parent_id,
      likes: c.like_count, dislikes: c.dislike_count, replyCount: c.reply_count, replies: [],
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
  // Series (playlist) navigation: if this video belongs to a channel
  // playlist with 2+ visible videos, viewers can follow it in episode
  // order from episode 1 (feedback cycle 4).
  const series = (() => {
    const pls = db.prepare(
      `SELECT p.id, p.title FROM playlists p JOIN playlist_items pi ON pi.playlist_id = p.id
       WHERE pi.video_id = ? ORDER BY p.id`
    ).all(id) as unknown as { id: number; title: string }[];
    for (const pl of pls) {
      const items = db.prepare(
        "SELECT v.* FROM playlist_items pi JOIN videos v ON v.id = pi.video_id WHERE pi.playlist_id = ? ORDER BY pi.position, pi.rowid"
      ).all(pl.id) as unknown as VideoRow[];
      const visible = items.filter((x) => (x.moderation || "ok") === "ok" && x.visibility !== "unlisted" && !(x.publish_at && new Date(x.publish_at).getTime() > Date.now()));
      const idx = visible.findIndex((x) => x.id === id);
      if (idx >= 0 && visible.length >= 2) {
        return {
          playlistId: pl.id, title: pl.title, total: visible.length, index: idx,
          first: visible[0], prev: idx > 0 ? visible[idx - 1] : null, next: idx < visible.length - 1 ? visible[idx + 1] : null,
          episodes: visible.map((x) => ({ id: x.id, title: x.title })),
        };
      }
    }
    return null;
  })();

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
          ) : v.ageRestricted ? (
            <AgeGate>
              <VideoPlayer
                src={v.url}
                srcLow={v.urlLow}
                poster={v.thumbnail || undefined}
                videoId={v.id}
                subtitle={v.subtitle}
                subtitleAuto={v.subtitleAuto}
                nextUrl={nextVideo ? `/watch/${nextVideo.id}` : null}
                initialTime={initialTime}
                durationHint={v.duration}
                realWidth={realDims.width} realHeight={realDims.height} lowHeight={lowHeight}
                srcOriginal={v.urlOriginal} origWidth={v.origWidth} origHeight={v.origHeight}
              />
            </AgeGate>
          ) : (
            <VideoPlayer
              src={v.url}
              srcLow={v.urlLow}
              poster={v.thumbnail || undefined}
              videoId={v.id}
              subtitle={v.subtitle}
              subtitleAuto={v.subtitleAuto}
              nextUrl={nextVideo ? `/watch/${nextVideo.id}` : null}
              initialTime={initialTime}
              durationHint={v.duration}
              realWidth={realDims.width} realHeight={realDims.height} lowHeight={lowHeight}
              srcOriginal={v.urlOriginal} origWidth={v.origWidth} origHeight={v.origHeight}
            />
          )}
        </div>
        <h1 className="mt-3 flex flex-wrap items-center gap-2 text-xl font-bold">
          {v.title}
          {v.kind === "live" && <LiveBadge />}
          {v.premiere && v.premiere.state !== "done" && <PremiereBadge state={v.premiere.state} />}
          {v.premiere?.state === "done" && <PremiereBadge state="done" />}
          {v.ageRestricted && <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white">年齢制限</span>}
          {v.sponsored && <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-black">案件{v.sponsoredLabel ? `：${v.sponsoredLabel}` : ""}</span>}
          {v.visibility === "unlisted" && <span className="rounded bg-neutral-600 px-1.5 py-0.5 text-[11px] font-bold text-white">限定公開</span>}
          {v.processing && <ProcessingBadge />}
        </h1>
        {v.processing && (
          <p className="mt-1.5 text-sm text-sky-300" data-testid="processing-note">
            {t(lang, "watch.processingNote")}
          </p>
        )}
        {v.collaborators.length > 0 && (
          <p className="mt-1.5 text-sm text-neutral-400" data-testid="collaborators">
            コラボ：
            {v.collaborators.map((c, i) => (
              <span key={c.handle}>
                {i > 0 && "、"}
                <Link href={`/channel/${c.handle}`} className="font-medium text-blue-400 hover:text-blue-300">{c.name}</Link>
              </span>
            ))}
          </p>
        )}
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
        {series && (
          <nav className="mt-4 rounded-xl bg-neutral-900 p-3 text-sm ring-1 ring-white/10" data-testid="series-nav" aria-label="シリーズ">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="rounded-full bg-violet-600 px-2.5 py-0.5 text-xs font-bold text-white">シリーズ</span>
              <Link href={`/playlist/${series.playlistId}`} className="font-semibold text-blue-400 hover:underline">{series.title}</Link>
              <span className="text-neutral-400">第{series.index + 1}話 / 全{series.total}話</span>
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {series.first.id !== id && (
                <Link href={`/watch/${series.first.id}`} className="btn-primary rounded-full px-3.5 py-1.5 text-xs font-bold">第1話から見る</Link>
              )}
              {series.prev && (
                <Link href={`/watch/${series.prev.id}`} className="rounded-full bg-neutral-800 px-3.5 py-1.5 text-xs font-medium hover:bg-neutral-700">← 前の話：{series.prev.title}</Link>
              )}
              {series.next && (
                <Link href={`/watch/${series.next.id}`} className="rounded-full bg-neutral-800 px-3.5 py-1.5 text-xs font-medium hover:bg-neutral-700">次の話：{series.next.title} →</Link>
              )}
            </div>
            <ol className="mt-3 space-y-1">
              {series.episodes.map((ep, i) => (
                <li key={ep.id} className="flex items-baseline gap-2">
                  <span className="shrink-0 text-xs text-neutral-500">{i + 1}.</span>
                  {ep.id === id
                    ? <span className="font-semibold text-neutral-100">{ep.title} <span className="text-xs text-violet-300">（再生中）</span></span>
                    : <Link href={`/watch/${ep.id}`} className="text-neutral-300 hover:text-blue-300 hover:underline">{ep.title}</Link>}
                </li>
              ))}
            </ol>
          </nav>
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
            resolution={`${realDims.width}×${realDims.height}`}
            origResolution={v.origHeight ? `${v.origWidth}×${v.origHeight}` : undefined}
            isLive={v.kind === "live"}
            liveStartedAt={v.live?.startedAt}
            channel={{ handle: v.channel.handle, name: v.channel.name, links: v.channel.links }}
          />
        )}
        {v.language || v.hasSubtitles ? (
          <p className="mt-2 text-xs text-neutral-400" data-testid="watch-langsubs">
            {v.language && <>言語：{v.language.label}</>}
            {v.language && v.hasSubtitles && " ・ "}
            {v.hasSubtitles && <>字幕（CC）：あり{v.subtitleAuto ? "（自動生成）" : ""}</>}
            {!v.hasSubtitles && v.language && <> ・ 字幕（CC）：{subtitleStateLabel(v.subtitleState)}</>}
          </p>
        ) : (
          <p className="mt-2 text-xs text-neutral-500" data-testid="watch-langsubs">字幕（CC）：{subtitleStateLabel(v.subtitleState)}</p>
        )}
        <p className="mt-1 text-xs" data-testid="watch-transcript-upload">
          <Link href={`/transcribe?video=${v.id}`} className="text-blue-400 underline">投稿者向け：文字稿・字幕をアップロードする</Link>
          <span className="text-neutral-500"> — 投稿者本人は自動処理を待たず、.srt／.vtt／.txt ファイルまたは貼り付けた文字稿テキストをこの動画に付けられます（要チャンネルトークン）。</span>
        </p>
        {v.transcriptUrl ? (
          <p className="mt-1 text-xs" data-testid="watch-transcript">
            <a href={v.transcriptUrl} target="_blank" rel="noreferrer" className="text-blue-400 underline">
              文字起こし（テキスト）を開く
            </a>
            <span className="text-neutral-500"> — 字幕・文字起こしはこの動画ページから確認できます。要約機能はありません。</span>
          </p>
        ) : v.subtitle ? (
          <p className="mt-1 text-xs" data-testid="watch-transcript">
            <a href={v.subtitle} target="_blank" rel="noreferrer" className="text-blue-400 underline">
              字幕（テキスト）を開く
            </a>
            <span className="text-neutral-500"> — この動画には字幕（CC）があります。字幕ファイル自体をテキストとして開けます（平文の文字起こしファイルはまだありません）。要約機能はありません。</span>
          </p>
        ) : null}
        {(v.transcriptUrl || v.subtitle) && (
          <p className="mt-1 text-xs text-neutral-500" data-testid="watch-transcript-url">
            {v.transcriptUrl
              ? <>文字起こしテキストのURL： https://musetube.hikamers.app{v.transcriptUrl}</>
              : <>字幕テキストのURL： https://musetube.hikamers.app{v.subtitle}</>}
          </p>
        )}
        <VideoExtras videoId={v.id} cards={v.cards} quizzes={v.quizzes} />
        <RecentTagsRecorder tags={tags} />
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
