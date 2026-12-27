"use client";
import { useState } from "react";
import VideoCard from "@/components/VideoCard";
import { IconTrash } from "@/components/icons";
import { getWatchLater, moveWatchLater, removeWatchLater, useStoreTick } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";
import LoginRequired, { useLoginGate } from "@/components/LoginRequired";
import { parseDbTime } from "@/lib/time";

type SortKey = "manual" | "added-desc" | "added-asc" | "popular" | "pub-desc" | "pub-asc";
type FilterKey = "all" | "video" | "short";

const SORTS: { key: SortKey; label: string }[] = [
  { key: "manual", label: "手動" },
  { key: "added-desc", label: "追加日（新しい順）" },
  { key: "added-asc", label: "追加日（古い順）" },
  { key: "popular", label: "人気順" },
  { key: "pub-desc", label: "公開日（新しい順）" },
  { key: "pub-asc", label: "公開日（古い順）" },
];

export default function WatchLaterPage() {
  const gate = useLoginGate();
  useStoreTick();
  const videos = useAllVideos();
  const ids = getWatchLater(); // stored order = manual order
  const [sort, setSort] = useState<SortKey>("manual");
  const [filter, setFilter] = useState<FilterKey>("all");

  // Addition order: the store prepends new items, so index 0 = most recently added.
  const addedIndex = new Map(ids.map((id, i) => [id, i]));
  let items = pickByIds(videos, ids);
  if (filter === "video") items = items.filter((v) => v.kind === "video");
  if (filter === "short") items = items.filter((v) => v.kind === "short");
  const sorted = [...items];
  if (sort === "added-desc") sorted.sort((a, b) => (addedIndex.get(a.id) ?? 0) - (addedIndex.get(b.id) ?? 0));
  else if (sort === "added-asc") sorted.sort((a, b) => (addedIndex.get(b.id) ?? 0) - (addedIndex.get(a.id) ?? 0));
  else if (sort === "popular") sorted.sort((a, b) => b.views - a.views);
  else if (sort === "pub-desc") sorted.sort((a, b) => parseDbTime(b.createdAt) - parseDbTime(a.createdAt));
  else if (sort === "pub-asc") sorted.sort((a, b) => parseDbTime(a.createdAt) - parseDbTime(b.createdAt));
  // "manual" keeps the stored order as-is.

  const chipCls = (on: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "btn-primary" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"}`;

  if (gate.blocked) return <LoginRequired feature="後で見る" />;
  if (!gate.ready) return <div className="mx-auto max-w-3xl px-4 py-6"><p className="text-neutral-400">読み込み中…</p></div>;
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">後で見る</h1>
      <p className="mb-4 text-xs text-neutral-500">「後で見る」は再生リストの1つとして、動画ページの「保存」から同じ流れで追加できます。保存はこのブラウザにだけ残ります。</p>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        <button type="button" className={chipCls(filter === "all")} onClick={() => setFilter("all")} data-testid="wl-filter-all">すべて</button>
        <button type="button" className={chipCls(filter === "video")} onClick={() => setFilter("video")} data-testid="wl-filter-video">動画</button>
        <button type="button" className={chipCls(filter === "short")} onClick={() => setFilter("short")} data-testid="wl-filter-short">ショート</button>
        <span className="mx-1 hidden h-5 w-px bg-neutral-700 sm:block" />
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          並び替え
          <select
            value={sort} onChange={(e) => setSort(e.target.value as SortKey)} data-testid="wl-sort"
            className="h-9 rounded-full border border-neutral-700 bg-[#121212] px-3 text-sm outline-none"
          >
            {SORTS.map((s) => <option key={s.key} value={s.key}>{s.label}</option>)}
          </select>
        </label>
        {sort === "manual" && items.length > 1 && (
          <span className="text-xs text-neutral-500">手動：各動画の ↑ ↓ で順序を変更できます</span>
        )}
      </div>
      {videos === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : sorted.length === 0 ? (
        <p className="text-neutral-400">「後で見る」に保存した動画はまだありません。</p>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="wl-list">
          {sorted.map((v) => (
            <div key={v.id}>
              <VideoCard v={v} />
              <div className="mt-1.5 flex items-center justify-between">
                {sort === "manual" ? (
                  <span className="flex gap-1">
                    <button type="button" onClick={() => moveWatchLater(v.id, -1)} data-testid={`wl-up-${v.id}`}
                      className="rounded-full px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label="上へ移動">↑ 上へ</button>
                    <button type="button" onClick={() => moveWatchLater(v.id, 1)} data-testid={`wl-down-${v.id}`}
                      className="rounded-full px-2 py-1 text-xs text-neutral-400 hover:bg-neutral-800 hover:text-neutral-100" aria-label="下へ移動">↓ 下へ</button>
                  </span>
                ) : <span />}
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
