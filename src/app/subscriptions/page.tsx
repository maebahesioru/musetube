"use client";
import { useEffect, useState } from "react";
import VideoCard, { LiveBadge } from "@/components/VideoCard";
import { IconBolt } from "@/components/icons";
import { getSubs, useStoreTick } from "@/lib/store";
import type { ApiVideo } from "@/lib/useVideos";
import LoginRequired, { useLoginGate } from "@/components/LoginRequired";

/**
 * Subscriptions page layout (top to bottom):
 *   1. Live streams from subscribed channels (section omitted when none)
 *   2. Shorts
 *   3. Regular (landscape) videos
 */
export default function SubscriptionsPage() {
  const gate = useLoginGate();
  useStoreTick();
  const handles = getSubs();
  const [all, setAll] = useState<ApiVideo[] | null>(null);

  useEffect(() => {
    let dead = false;
    if (handles.length === 0) { setAll([]); return; }
    (async () => {
      const lists = await Promise.all(handles.map(async (h) => {
        try {
          const j = await fetch(`/api/videos?channel=${encodeURIComponent(h)}&limit=24`).then((r) => r.json()).catch(() => ({ videos: [] }));
          return (j.videos || []) as ApiVideo[];
        } catch { return [] as ApiVideo[]; }
      }));
      if (!dead) setAll(lists.flat().sort((a, b) => b.id - a.id));
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handles.join(",")]);

  const live = (all ?? []).filter((v) => v.kind === "live" && v.live?.status !== "ended");
  const shorts = (all ?? []).filter((v) => v.kind === "short");
  const videos = (all ?? []).filter((v) => v.kind === "video");

  if (gate.blocked) return <LoginRequired feature="登録チャンネル" />;
  if (!gate.ready) return <div className="mx-auto max-w-3xl px-4 py-6"><p className="text-neutral-400">読み込み中…</p></div>;
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">登録チャンネル</h1>
      <p className="mb-5 text-xs text-neutral-500">
        ここでの登録はこのブラウザに保存される視聴者向けフォローです（Museのトークンによる登録者数とは別に数えます）。
        チャンネルページの「チャンネル登録」ボタンから追加できます。
      </p>
      {handles.length === 0 ? (
        <p className="text-neutral-400">登録しているチャンネルはまだありません。</p>
      ) : all === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : all.length === 0 ? (
        <p className="text-neutral-400">登録チャンネルの動画はまだありません。</p>
      ) : (
        <div className="space-y-10">
          {live.length > 0 && (
            <section data-testid="subs-section-live">
              <h2 className="mb-3 flex items-center gap-2 font-bold"><LiveBadge /> ライブ</h2>
              <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {live.map((v) => <VideoCard key={v.id} v={v} />)}
              </div>
            </section>
          )}
          {shorts.length > 0 && (
            <section data-testid="subs-section-shorts">
              <h2 className="mb-3 flex items-center gap-2 font-bold"><span className="text-rose-500"><IconBolt size={19} /></span> ショート</h2>
              <div className="grid max-w-[880px] grid-cols-3 gap-3">
                {shorts.map((v) => <VideoCard key={v.id} v={v} />)}
              </div>
            </section>
          )}
          {videos.length > 0 && (
            <section data-testid="subs-section-videos">
              <h2 className="mb-3 font-bold">動画</h2>
              <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {videos.map((v) => <VideoCard key={v.id} v={v} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
