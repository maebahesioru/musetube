import { notFound } from "next/navigation";
import Link from "next/link";
import getDb, { publicChannel, publicVideo, type ChannelRow, type VideoRow } from "@/lib/db";
import VideoCard from "@/components/VideoCard";

export const dynamic = "force-dynamic";

/** Server-side (channel) playlist page. Distinct from the viewer's local
 *  /playlists pages, which are browser-local collections. */
export default async function PlaylistPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const db = getDb();
  const pl = db.prepare("SELECT * FROM playlists WHERE id = ?").get(id) as { id: number; channel_id: number; title: string; created_at: string } | undefined;
  if (!pl) notFound();
  const chRow = db.prepare("SELECT * FROM channels WHERE id = ?").get(pl.channel_id) as unknown as ChannelRow | undefined;
  const items = db.prepare(
    "SELECT v.* FROM playlist_items pi JOIN videos v ON v.id = pi.video_id WHERE pi.playlist_id = ? ORDER BY pi.position, pi.rowid"
  ).all(id) as unknown as VideoRow[];
  const visible = items.filter((v) => (v.moderation || "ok") === "ok" && v.visibility !== "unlisted" && !(v.publish_at && new Date(v.publish_at).getTime() > Date.now()));
  const videos = visible.map(publicVideo);
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-6">
      <h1 className="text-2xl font-bold">{pl.title}</h1>
      {chRow && (
        <p className="mt-1 text-sm text-neutral-400">
          <Link href={`/channel/${chRow.handle}`} className="text-blue-400 hover:underline">{publicChannel(chRow).name}</Link>
          {" • "}{videos.length} 本の動画
        </p>
      )}
      {videos.length > 0 ? (
        <div className="mt-6 grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {videos.map((v) => <VideoCard key={v.id} v={v} />)}
        </div>
      ) : (
        <p className="mt-8 text-neutral-400">まだ動画がありません。</p>
      )}
    </div>
  );
}
