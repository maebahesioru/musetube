"use client";
import { useState } from "react";
import VideoCard from "@/components/VideoCard";
import { IconPause, IconPlay, IconSearch, IconTrash } from "@/components/icons";
import {
  clearHistory, getHistory, isHistoryPaused, removeHistory, setHistoryPaused, useStoreTick,
} from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";
import LoginRequired, { useLoginGate } from "@/components/LoginRequired";

type ChipKey = "all" | "video" | "short" | "podcast" | "music";
const CHIPS: { key: ChipKey; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "video", label: "動画" },
  { key: "short", label: "ショート" },
  { key: "podcast", label: "ポッドキャスト" },
  { key: "music", label: "音楽" },
];

export default function HistoryPage() {
  const gate = useLoginGate();
  useStoreTick();
  const videos = useAllVideos();
  const history = getHistory();
  const [chip, setChip] = useState<ChipKey>("all");
  const [query, setQuery] = useState("");
  const paused = isHistoryPaused();

  const allItems = pickByIds(videos, history.map((h) => h.id));
  const watchedAt = new Map(history.map((h) => [h.id, h.watchedAt]));
  const q = query.trim().toLowerCase();
  const items = allItems.filter((v) => {
    if (chip === "video" && v.kind !== "video") return false;
    if (chip === "short" && v.kind !== "short") return false;
    if (chip === "podcast" && v.category !== "ポッドキャスト") return false;
    if (chip === "music" && v.category !== "音楽") return false;
    if (q && !v.title.toLowerCase().includes(q) && !(v.channel?.name.toLowerCase().includes(q))) return false;
    return true;
  });

  if (gate.blocked) return <LoginRequired feature="視聴履歴" />;
  if (!gate.ready) return <div className="mx-auto max-w-3xl px-4 py-6"><p className="text-neutral-400">読み込み中…</p></div>;
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-4 text-xl font-bold">視聴履歴</h1>
      <div className="flex flex-col gap-6 lg:flex-row">
        <div className="min-w-0 flex-1">
          <div className="mb-5 flex flex-wrap gap-2" role="tablist" aria-label="履歴フィルター">
            {CHIPS.map((c) => (
              <button
                key={c.key} type="button" role="tab" aria-selected={chip === c.key}
                onClick={() => setChip(c.key)} data-testid={`history-chip-${c.key}`}
                className={`rounded-lg px-3 py-1.5 text-sm font-medium transition ${chip === c.key ? "btn-primary" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"}`}
              >
                {c.label}
              </button>
            ))}
          </div>
          <p className="mb-5 text-xs text-neutral-500">履歴はこのブラウザにだけ保存されます（アカウントには紐づきません）。最新100件まで。</p>
          {videos === null ? (
            <p className="text-neutral-400">読み込み中…</p>
          ) : items.length === 0 ? (
            <p className="text-neutral-400">
              {history.length === 0 ? "まだ視聴履歴がありません。動画を再生するとここに表示されます。" : "条件に合う履歴がありません。"}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 xl:grid-cols-3" data-testid="history-list">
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
        {/* Right-side history controls (YouTube-style) */}
        <aside className="w-full shrink-0 space-y-4 lg:w-72" data-testid="history-side">
          <label className="flex h-10 items-center gap-2 rounded-full border border-neutral-700 bg-[#121212] px-3">
            <IconSearch size={17} />
            <input
              value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="履歴内を検索" data-testid="history-search"
              className="w-full bg-transparent text-sm outline-none"
            />
          </label>
          <button
            type="button" data-testid="history-clear-all"
            onClick={() => { if (window.confirm("視聴履歴をすべて削除します。よろしいですか？")) clearHistory(); }}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-neutral-800"
          >
            <IconTrash size={19} /> 全て削除
          </button>
          <button
            type="button" data-testid="history-pause-toggle" aria-pressed={paused}
            onClick={() => setHistoryPaused(!paused)}
            className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm hover:bg-neutral-800"
          >
            {paused ? <IconPlay size={19} /> : <IconPause size={19} />}
            {paused ? "履歴の保存を再開" : "保存しない（履歴を一時停止）"}
          </button>
          {paused && <p className="px-3 text-xs leading-relaxed text-rose-300">履歴の保存は一時停止中です。この間の視聴は記録されません。</p>}
        </aside>
      </div>
    </div>
  );
}
