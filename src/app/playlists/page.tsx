"use client";
import { useState } from "react";
import Link from "next/link";
import { getPlaylists, getWatchLater, createPlaylist, deletePlaylist, useStoreTick, type Playlist } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";
import { IconPlus, IconTrash, IconPlaylist, IconClockLater } from "@/components/icons";

type FilterKey = "all" | "playlists" | "music" | "mine";
type SortKey = "new" | "name";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "すべて" },
  { key: "playlists", label: "再生リスト" },
  { key: "music", label: "音楽" },
  { key: "mine", label: "自分が所有" },
];

type Entry = {
  id: string; name: string; count: number; href: string; createdAt: number;
  thumb: string | null; isWatchLater: boolean; isMusic: boolean;
};

export default function PlaylistsPage() {
  useStoreTick();
  const videos = useAllVideos();
  const playlists = getPlaylists();
  const watchLaterIds = getWatchLater();
  const [name, setName] = useState("");
  const [filter, setFilter] = useState<FilterKey>("all");
  const [sort, setSort] = useState<SortKey>("new");

  const isMusicList = (p: Playlist) => {
    if (/音楽|music|プレイリスト.*曲/i.test(p.name)) return true;
    const vs = pickByIds(videos, p.videoIds);
    return vs.length > 0 && vs.every((v) => v.category === "音楽");
  };

  const entries: Entry[] = [
    {
      id: "__watch_later__", name: "後で見る", count: watchLaterIds.length,
      href: "/watch-later", createdAt: 0,
      thumb: pickByIds(videos, watchLaterIds.slice(0, 1))[0]?.thumbnail ?? null,
      isWatchLater: true, isMusic: false,
    },
    ...playlists.map((p) => ({
      id: p.id, name: p.name, count: p.videoIds.length,
      href: `/playlists/${p.id}`, createdAt: p.createdAt,
      thumb: pickByIds(videos, p.videoIds.slice(0, 1))[0]?.thumbnail ?? null,
      isWatchLater: false, isMusic: isMusicList(p),
    })),
  ];

  const filtered = entries.filter((e) => {
    if (filter === "all") return true;
    if (filter === "playlists") return !e.isWatchLater;
    if (filter === "music") return e.isMusic;
    if (filter === "mine") return !e.isWatchLater; // viewer-created lists (Watch later is a system list)
    return true;
  });
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "name") return a.name.localeCompare(b.name, "ja");
    // Newest first; the Watch later entry always stays on top.
    if (a.isWatchLater) return -1;
    if (b.isWatchLater) return 1;
    return b.createdAt - a.createdAt;
  });

  const chipCls = (on: boolean) =>
    `rounded-lg px-3 py-1.5 text-sm font-medium transition ${on ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-200 hover:bg-neutral-700"}`;

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">再生リスト</h1>
      <p className="mb-5 text-xs text-neutral-500">再生リストはこのブラウザにだけ保存されます。「後で見る」も再生リストの1つとしてここに並びます。動画ページの「保存」からも作成・追加できます。</p>
      <div className="mb-5 flex flex-wrap items-center gap-2">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" onClick={() => setFilter(f.key)} data-testid={`pl-filter-${f.key}`}
            className={chipCls(filter === f.key)} aria-pressed={filter === f.key}>
            {f.label}
          </button>
        ))}
        <span className="mx-1 hidden h-5 w-px bg-neutral-700 sm:block" />
        <label className="flex items-center gap-2 text-sm text-neutral-300">
          並び替え
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} data-testid="pl-sort"
            className="h-9 rounded-full border border-neutral-700 bg-[#121212] px-3 text-sm outline-none">
            <option value="new">新しい順</option>
            <option value="name">名前順</option>
          </select>
        </label>
      </div>
      <form
        className="mb-6 flex max-w-md gap-2"
        onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; createPlaylist(name); setName(""); }}
      >
        <input
          value={name} onChange={(e) => setName(e.target.value)}
          placeholder="新しい再生リストの名前"
          className="h-10 min-w-0 flex-1 rounded-full border border-neutral-700 bg-[#121212] px-4 text-sm outline-none focus:border-rose-600"
        />
        <button type="submit" className="flex h-10 items-center gap-1 rounded-full bg-rose-600 px-4 text-sm font-semibold hover:bg-rose-500">
          <IconPlus size={17} /> 作成
        </button>
      </form>
      {sorted.length === 0 ? (
        <p className="text-neutral-400">条件に合う再生リストがありません。</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" data-testid="pl-list">
          {sorted.map((e) => (
            <div key={e.id} className="group relative">
              <Link href={e.href} className="block">
                <div className="relative aspect-video overflow-hidden rounded-xl bg-neutral-900">
                  {e.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={e.thumb} alt={e.name} className="h-full w-full object-cover" />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-neutral-600">
                      {e.isWatchLater ? <IconClockLater size={44} /> : <IconPlaylist size={44} />}
                    </div>
                  )}
                  <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-xs">
                    <IconPlaylist size={13} /> {e.count}本
                  </span>
                </div>
                <p className="mt-2 line-clamp-2 text-sm font-medium">{e.name}</p>
                <p className="text-xs text-neutral-500">
                  {e.isWatchLater ? "システムのリスト" : `${new Date(e.createdAt).toLocaleDateString("ja-JP")} 作成`}
                </p>
              </Link>
              {!e.isWatchLater && (
                <button
                  type="button" onClick={() => deletePlaylist(e.id)}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-neutral-300 opacity-0 transition hover:text-white group-hover:opacity-100"
                  aria-label="再生リストを削除"
                >
                  <IconTrash size={16} />
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
