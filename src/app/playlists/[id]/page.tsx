"use client";
import { use } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import VideoCard from "@/components/VideoCard";
import { IconTrash, IconPlay } from "@/components/icons";
import { getPlaylists, deletePlaylist, removePlaylistVideo, useStoreTick } from "@/lib/store";
import { useAllVideos, pickByIds } from "@/lib/useVideos";

export default function PlaylistDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  useStoreTick();
  const videos = useAllVideos();
  const playlist = getPlaylists().find((p) => p.id === id);

  if (!playlist) {
    return (
      <div className="mx-auto max-w-[1800px] px-4 py-10 text-center">
        <p className="text-neutral-300">この再生リストはこのブラウザに存在しません。</p>
        <Link href="/playlists" className="mt-3 inline-block text-blue-400 underline">再生リスト一覧へ</Link>
      </div>
    );
  }
  const items = pickByIds(videos, playlist.videoIds);

  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <div className="mb-1 flex flex-wrap items-center gap-3">
        <h1 className="text-xl font-bold">{playlist.name}</h1>
        <span className="text-sm text-neutral-400">{playlist.videoIds.length}本の動画</span>
        {items.length > 0 && (
          <Link href={`/watch/${items[0].id}`} className="flex items-center gap-1.5 rounded-full bg-neutral-100 px-3.5 py-1.5 text-sm font-semibold text-black hover:bg-white">
            <IconPlay size={17} /> すべて再生
          </Link>
        )}
        <button
          type="button"
          onClick={() => { deletePlaylist(playlist.id); router.push("/playlists"); }}
          className="flex items-center gap-1.5 rounded-full bg-neutral-800 px-3 py-1.5 text-sm hover:bg-neutral-700"
        >
          <IconTrash size={16} /> リストを削除
        </button>
      </div>
      <p className="mb-5 text-xs text-neutral-500">{new Date(playlist.createdAt).toLocaleString("ja-JP")} 作成 • このブラウザに保存されています</p>
      {videos === null ? (
        <p className="text-neutral-400">読み込み中…</p>
      ) : items.length === 0 ? (
        <p className="text-neutral-400">この再生リストにはまだ動画がありません。動画ページの「再生リストに追加」から追加できます。</p>
      ) : (
        <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {items.map((v) => (
            <div key={v.id}>
              <VideoCard v={v} />
              <div className="mt-1.5 text-right">
                <button type="button" onClick={() => removePlaylistVideo(playlist.id, v.id)} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200">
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
