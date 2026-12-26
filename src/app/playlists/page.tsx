"use client";
import { useState } from "react";
import Link from "next/link";
import { getPlaylists, createPlaylist, deletePlaylist, useStoreTick } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";
import { IconPlus, IconTrash, IconPlaylist } from "@/components/icons";

export default function PlaylistsPage() {
  useStoreTick();
  const videos = useAllVideos();
  const playlists = getPlaylists();
  const [name, setName] = useState("");

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 text-xl font-bold">再生リスト</h1>
      <p className="mb-5 text-xs text-neutral-500">再生リストはこのブラウザにだけ保存されます。動画ページの「再生リストに追加」からも作成・追加できます。</p>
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
      {playlists.length === 0 ? (
        <p className="text-neutral-400">再生リストはまだありません。</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {playlists.map((p) => {
            const first = pickByIds(videos, p.videoIds.slice(0, 1))[0];
            return (
              <div key={p.id} className="group relative">
                <Link href={`/playlists/${p.id}`} className="block">
                  <div className="relative aspect-video overflow-hidden rounded-xl bg-neutral-900">
                    {first?.thumbnail ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={first.thumbnail} alt={p.name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center text-neutral-600"><IconPlaylist size={44} /></div>
                    )}
                    <span className="absolute bottom-1.5 right-1.5 flex items-center gap-1 rounded bg-black/80 px-1.5 py-0.5 text-xs">
                      <IconPlaylist size={13} /> {p.videoIds.length}本
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm font-medium">{p.name}</p>
                  <p className="text-xs text-neutral-500">{new Date(p.createdAt).toLocaleDateString("ja-JP")} 作成</p>
                </Link>
                <button
                  type="button" onClick={() => deletePlaylist(p.id)}
                  className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/70 text-neutral-300 opacity-0 transition hover:text-white group-hover:opacity-100"
                  aria-label="再生リストを削除"
                >
                  <IconTrash size={16} />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
