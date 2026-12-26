"use client";
import { useEffect, useRef, useState } from "react";
import {
  getPlaylists, createPlaylist, playlistHas, togglePlaylistVideo,
  isWatchLater, toggleWatchLater, useStoreTick,
} from "@/lib/store";
import { IconClockLater, IconPlaylist, IconCheck, IconPlus } from "./icons";

/** Viewer-side save buttons on the watch page: Watch Later + add to playlist (localStorage). */
export default function SaveActions({ videoId }: { videoId: number }) {
  useStoreTick();
  const [open, setOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);
  const later = isWatchLater(videoId);
  const playlists = getPlaylists();

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open ]);

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => toggleWatchLater(videoId)}
        className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm transition ${later ? "bg-neutral-100 font-semibold text-black" : "bg-neutral-800 hover:bg-neutral-700"}`}
        aria-pressed={later}
      >
        {later ? <IconCheck size={18} /> : <IconClockLater size={18} />} 後で見る
      </button>
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1.5 text-sm hover:bg-neutral-700"
          aria-expanded={open}
        >
          <IconPlaylist size={18} /> 再生リストに追加
        </button>
        {open && (
          <div className="absolute right-0 z-30 mt-2 w-64 rounded-xl bg-neutral-800 p-2 shadow-xl ring-1 ring-white/10">
            {playlists.length === 0 && <p className="px-2 py-1.5 text-xs text-neutral-400">再生リストはまだありません。下から作成できます。</p>}
            <ul className="max-h-56 overflow-y-auto">
              {playlists.map((p) => {
                const has = playlistHas(p.id, videoId);
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => togglePlaylistVideo(p.id, videoId)}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-2 text-left text-sm hover:bg-neutral-700"
                    >
                      <span className={`flex h-5 w-5 items-center justify-center rounded border ${has ? "border-transparent bg-rose-600 text-white" : "border-neutral-500"}`}>
                        {has && <IconCheck size={14} />}
                      </span>
                      <span className="min-w-0 flex-1 truncate">{p.name}</span>
                      <span className="text-xs text-neutral-400">{p.videoIds.length}本</span>
                    </button>
                  </li>
                );
              })}
            </ul>
            <form
              className="mt-1 flex gap-1.5 border-t border-neutral-700 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                const p = createPlaylist(newName);
                togglePlaylistVideo(p.id, videoId);
                setNewName("");
              }}
            >
              <input
                value={newName} onChange={(e) => setNewName(e.target.value)}
                placeholder="新しい再生リスト名"
                className="h-9 min-w-0 flex-1 rounded-lg bg-neutral-900 px-2.5 text-sm outline-none ring-rose-600 focus:ring-1"
              />
              <button type="submit" className="flex h-9 items-center gap-1 rounded-lg bg-rose-600 px-2.5 text-sm font-semibold hover:bg-rose-500">
                <IconPlus size={16} /> 作成
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
