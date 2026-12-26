"use client";
import VideoCard from "@/components/VideoCard";
import { IconTrash } from "@/components/icons";
import { getWatchLater, removeWatchLater, useStoreTick } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";

export default function WatchLaterPage() {
  useStoreTick();
  const videos = useAllVideos();
  const ids = getWatchLater();
  const items = pickByIds(videos, ids);

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">後で見る</h1>
      <p className="mb-5 text-xs text-neutral-500">保存はこのブラウザにだけ残ります。動画ページの「後で見る」ボタンから追加できます。</p>
      {videos === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : items.length === 0 ? (
        <p className="text-neutral-400">「後で見る」に保存した動画はまだありません。</p>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((v) => (
            <div key={v.id}>
              <VideoCard v={v} />
              <div className="mt-1.5 text-right">
                <button type="button" onClick={() => removeWatchLater(v.id)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200">
                  <IconTrash size={14} /> リストから削除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
