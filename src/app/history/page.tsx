"use client";
import VideoCard from "@/components/VideoCard";
import { IconTrash } from "@/components/icons";
import { getHistory, removeHistory, clearHistory, useStoreTick } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";

export default function HistoryPage() {
  useStoreTick();
  const videos = useAllVideos();
  const history = getHistory();
  const items = pickByIds(videos, history.map((h) => h.id));
  const watchedAt = new Map(history.map((h) => [h.id, h.watchedAt]));

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-bold">視聴履歴</h1>
        {history.length > 0 && (
          <button
            type="button" onClick={() => clearHistory()}
            className="flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1.5 text-sm hover:bg-neutral-700"
          >
            <IconTrash size={17} /> 履歴をすべて消去
          </button>
        )}
      </div>
      <p className="mb-5 text-xs text-neutral-500">履歴はこのブラウザにだけ保存されます（アカウントには紐づきません）。最新100件まで。</p>
      {videos === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : items.length === 0 ? (
        <p className="text-neutral-400">まだ視聴履歴がありません。動画を再生するとここに表示されます。</p>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((v) => (
            <div key={v.id}>
              <VideoCard v={v} />
              <div className="mt-1.5 flex items-center justify-between text-xs text-neutral-500">
                <span>{new Date(watchedAt.get(v.id) || 0).toLocaleString("ja-JP")} に視聴</span>
                <button type="button" onClick={() => removeHistory(v.id)} className="flex items-center gap-1 rounded-full px-2 py-1 hover:bg-neutral-800 hover:text-neutral-200">
                  <IconTrash size={14} /> 削除
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
