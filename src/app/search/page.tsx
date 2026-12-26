import VideoCard from "@/components/VideoCard";
import { listVideos } from "@/lib/server";

export const dynamic = "force-dynamic";

export default async function Search({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = (await searchParams).q || "";
  const results = q ? listVideos({ q, limit: 40 }) : [];
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-5">
      <h1 className="mb-4 text-lg font-bold">「{q}」の検索結果（{results.length}件）</h1>
      <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {results.map((v) => <VideoCard key={v.id} v={v} />)}
      </div>
      {results.length === 0 && <p className="text-neutral-400">見つかりませんでした。</p>}
    </div>
  );
}
