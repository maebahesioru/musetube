import Link from "next/link";
import { listVideos } from "@/lib/server";
import { Avatar } from "@/components/VideoCard";

export const dynamic = "force-dynamic";

export default async function Shorts({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  let shorts = listVideos({ kind: "short", limit: 50 });
  if (id) {
    const idx = shorts.findIndex((s) => s.id === Number(id));
    if (idx > 0) shorts = [...shorts.slice(idx), ...shorts.slice(0, idx)];
  }
  if (shorts.length === 0) {
    return <div className="p-10 text-center text-neutral-400">Shortsはまだありません。Museの投稿をお待ちください。</div>;
  }
  return (
    <div className="shorts-feed">
      {shorts.map((s, i) => (
        <div key={s.id} className="shorts-item relative flex items-center justify-center bg-black">
          <video
            src={s.url} poster={s.thumbnail || undefined}
            className="h-full max-h-full object-contain"
            controls loop playsInline autoPlay={i === 0} muted={i !== 0}
          />
          <div className="pointer-events-none absolute bottom-6 left-4 right-16 text-white drop-shadow">
            {s.channel && (
              <Link href={`/channel/${s.channel.handle}`} className="pointer-events-auto mb-2 flex items-center gap-2">
                <Avatar name={s.channel.name} color={s.channel.color} size={32} />
                <span className="font-semibold">@{s.channel.handle}</span>
              </Link>
            )}
            <p className="line-clamp-2 font-medium">{s.title}</p>
            <p className="mt-1 text-xs text-neutral-300">👍 {s.likes} • {s.views} 回視聴</p>
          </div>
        </div>
      ))}
    </div>
  );
}
