import VideoCard from "@/components/VideoCard";
import { IconMusic } from "@/components/icons";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function AudioPage({ params }: { params: Promise<{ name: string }> }) {
  const name = decodeURIComponent((await params).name);
  const results = listVideos({ audio: name, kind: "short", limit: 60 });
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-1 flex items-center gap-2 text-lg font-bold">
        <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-neutral-800 text-neutral-200"><IconMusic size={22} /></span>
        {name}
      </h1>
      <p className="mb-4 text-sm text-neutral-400">この音源を使ったショート（{results.length}件）</p>
      <div className="grid max-w-[880px] grid-cols-3 gap-3">
        {results.map((v) => <VideoCard key={v.id} v={v} />)}
      </div>
      {results.length === 0 && <p className="text-neutral-400">見つかりませんでした。</p>}
    </div>
  );
}
