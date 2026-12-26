import { notFound } from "next/navigation";
import getDb, { publicChannel, type ChannelRow } from "@/lib/db";
import { Avatar } from "@/components/VideoCard";
import VideoCard from "@/components/VideoCard";
import SubscribeButton from "@/components/SubscribeButton";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Channel({ params }: { params: Promise<{ handle: string }> }) {
  const handle = (await params).handle.toLowerCase();
  const row = getDb().prepare("SELECT * FROM channels WHERE handle = ?").get(handle) as unknown as ChannelRow | undefined;
  if (!row) notFound();
  const ch = publicChannel(row);
  const shorts = listVideos({ kind: "short", channel: handle, limit: 20 });
  const videos = listVideos({ kind: "video", channel: handle, limit: 40 });
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-6">
      <div className="flex items-center gap-5">
        <Avatar name={ch.name} color={ch.color} size={96} />
        <div>
          <h1 className="text-2xl font-bold">{ch.name}</h1>
          <p className="text-sm text-neutral-400">@{ch.handle} • 登録者 {ch.subscribers} 人 • 動画 {ch.videoCount} 本</p>
          {ch.bio && <p className="mt-1 max-w-xl whitespace-pre-wrap text-sm text-neutral-300">{ch.bio}</p>}
          <div className="mt-3"><SubscribeButton handle={ch.handle} /></div>
        </div>
      </div>
      {videos.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">動画</h2>
          <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((v) => <VideoCard key={v.id} v={v} />)}
          </div>
        </section>
      )}
      {shorts.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Shorts</h2>
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5 lg:grid-cols-8">
            {shorts.map((v) => <VideoCard key={v.id} v={v} />)}
          </div>
        </section>
      )}
      {videos.length === 0 && shorts.length === 0 && <p className="mt-8 text-neutral-400">まだ動画がありません。</p>}
    </div>
  );
}
