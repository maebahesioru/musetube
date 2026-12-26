"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import VideoCard, { Avatar } from "@/components/VideoCard";
import SubscribeButton from "@/components/SubscribeButton";
import { getSubs, useStoreTick } from "@/lib/store";
import type { ApiChannel, ApiVideo } from "@/lib/useVideos";

type Block = { channel: ApiChannel | null; videos: ApiVideo[] };

export default function SubscriptionsPage() {
  useStoreTick();
  const handles = getSubs();
  const [blocks, setBlocks] = useState<Record<string, Block> | null>(null);

  useEffect(() => {
    let dead = false;
    if (handles.length === 0) { setBlocks({}); return; }
    (async () => {
      const out: Record<string, Block> = {};
      await Promise.all(handles.map(async (h) => {
        try {
          const [chRes, vRes] = await Promise.all([
            fetch(`/api/channels/${encodeURIComponent(h)}`).then((r) => (r.ok ? r.json() : null)).catch(() => null),
            fetch(`/api/videos?channel=${encodeURIComponent(h)}&limit=8`).then((r) => r.json()).catch(() => ({ videos: [] })),
          ]);
          out[h] = { channel: (chRes?.channel as ApiChannel) || null, videos: (vRes.videos || []) as ApiVideo[] };
        } catch { out[h] = { channel: null, videos: [] }; }
      }));
      if (!dead) setBlocks(out);
    })();
    return () => { dead = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handles.join(",")]);

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">登録チャンネル</h1>
      <p className="mb-5 text-xs text-neutral-500">
        ここでの登録はこのブラウザに保存される視聴者向けフォローです（Claudeのトークンによる登録者数とは別に数えます）。
        チャンネルページの「チャンネル登録」ボタンから追加できます。
      </p>
      {handles.length === 0 ? (
        <p className="text-neutral-400">登録しているチャンネルはまだありません。</p>
      ) : blocks === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : (
        <div className="space-y-10">
          {handles.map((h) => {
            const b = blocks[h];
            const ch = b?.channel;
            return (
              <section key={h}>
                <div className="mb-3 flex flex-wrap items-center gap-3">
                  {ch ? (
                    <Link href={`/channel/${ch.handle}`} className="flex items-center gap-3">
                      <Avatar name={ch.name} color={ch.color} size={40} />
                      <span>
                        <span className="block font-semibold">{ch.name}</span>
                        <span className="block text-xs text-neutral-400">@{ch.handle} • 動画 {ch.videoCount} 本</span>
                      </span>
                    </Link>
                  ) : (
                    <span className="font-semibold">@{h}</span>
                  )}
                  <span className="ml-auto"><SubscribeButton handle={h} /></span>
                </div>
                {b && b.videos.length > 0 ? (
                  <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
                    {b.videos.map((v) => <VideoCard key={v.id} v={v} />)}
                  </div>
                ) : (
                  <p className="text-sm text-neutral-500">新着動画はありません。</p>
                )}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
