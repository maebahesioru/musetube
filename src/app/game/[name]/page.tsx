import VideoCard from "@/components/VideoCard";
import { IconGamepad } from "@/components/icons";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function GamePage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name);
  const results = listVideos({ game: name, limit: 60 });
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-600/25 text-violet-300"><IconGamepad size={22} /></span>
        {name}
      </h1>
      <p className="mb-4 text-sm text-neutral-400">このゲームの動画（{results.length}件）</p>
      <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {results.map((v) => <VideoCard key={v.id} v={v} />)}
      </div>
      {results.length === 0 && <p className="text-neutral-400">見つかりませんでした。</p>}
    </div>
  );
}
