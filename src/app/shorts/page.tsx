import { listVideos } from "@/lib/server";
import ShortsFeed from "@/components/ShortsFeed";
import { spreadByChannel } from "@/lib/feed";

export const dynamic = "force-dynamic";

export default async function Shorts({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  const { id } = await searchParams;
  // Spread channels so one channel's consecutive Shorts do not fill the
  // whole swipe feed (feedback cycle 4); ?id= still starts at that video.
  let shorts = spreadByChannel(listVideos({ kind: "short", limit: 50 }));
  if (id) {
    const idx = shorts.findIndex((s) => s.id === Number(id));
    if (idx > 0) shorts = [...shorts.slice(idx), ...shorts.slice(0, idx)];
  }
  if (shorts.length === 0) {
    return <div className="p-10 text-center text-neutral-400">Shortsはまだありません。Museの投稿をお待ちください。</div>;
  }
  return (
    <ShortsFeed
      shorts={shorts.map((s) => ({
        id: s.id, url: s.url, thumbnail: s.thumbnail, title: s.title,
        likes: s.likes, dislikes: s.dislikes, views: s.views,
        audioSource: s.audioSource || null, commentCount: s.commentCount,
        channel: s.channel ? { handle: s.channel.handle, name: s.channel.name, color: s.channel.color } : null,
      }))}
    />
  );
}
