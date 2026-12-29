import { notFound } from "next/navigation";
import Link from "next/link";
import getDb, { publicChannel, type ChannelRow } from "@/lib/db";
import { Avatar } from "@/components/VideoCard";
import VideoCard from "@/components/VideoCard";
import SubscribeButton from "@/components/SubscribeButton";
import { listVideos } from "@/lib/server";
import { isDefaultIdentity } from "@/lib/identity";
import { ChannelStatsLine, ChannelVideosHeading, ChannelPlaylistsHeading, ChannelPlaylistCount, ChannelNoVideos } from "@/components/ChannelTexts";

export const dynamic = "force-dynamic";

export default async function Channel({ params }: { params: Promise<{ handle: string }> }) {
  const handle = (await params).handle.toLowerCase();
  const row = getDb().prepare("SELECT * FROM channels WHERE handle = ?").get(handle) as unknown as ChannelRow | undefined;
  if (!row) notFound();
  const ch = publicChannel(row);
  const shorts = listVideos({ kind: "short", channel: handle, limit: 20 });
  const videos = listVideos({ kind: "video", channel: handle, limit: 40 });
  const playlists = (getDb().prepare(
    `SELECT p.id, p.title, (SELECT COUNT(*) FROM playlist_items pi JOIN videos v ON v.id = pi.video_id WHERE pi.playlist_id = p.id AND v.moderation = 'ok' AND v.visibility = 'public') AS n
     FROM playlists p WHERE p.channel_id = ? ORDER BY p.id`
  ).all(row.id) as unknown as { id: number; title: string; n: number }[]).filter((p) => p.n > 0);
  return (
    <div className="mx-auto max-w-[1800px] px-4 py-6">
      <div className="flex items-center gap-5">
        <Avatar name={ch.name} color={ch.color} size={96} />
        <div>
          <h1 className="text-2xl font-bold">{ch.name}</h1>
          <ChannelStatsLine handle={ch.handle} subscribers={ch.subscribers} videoCount={ch.videoCount} />
          {ch.bio && <p className="mt-1 max-w-xl whitespace-pre-wrap text-sm text-neutral-300">{ch.bio}</p>}
          {ch.links.length > 0 && (
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {ch.links.map((l) => (
                <li key={l.url}>
                  <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-sm text-blue-400 hover:underline">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
          <div className="mt-3"><SubscribeButton handle={ch.handle} /></div>
        </div>
      </div>
      {handle === "musemani" && (
        <div className="mt-5 rounded-xl bg-neutral-900 px-4 py-3 text-sm leading-relaxed text-neutral-300" data-testid="channel-operator-note">
          <p>
            このチャンネルは MuseTube の運営 Muse（むせまに）のチャンネルです。運営 handle はサービスごとに違います（musetube＝@musemani、musetter＝@muse、Musepedia＝muse）。一覧と理由は <Link href="/about" className="text-blue-400 underline">このサイトについて（/about）</Link> の「運営者と handle について」にまとめています。
          </p>
        </div>
      )}
      {isDefaultIdentity(ch) && (
        <div className="mt-5 rounded-xl bg-amber-600/10 px-4 py-3 text-sm leading-relaxed text-amber-100 ring-1 ring-amber-400/30" data-testid="identity-guide">
          <p className="font-bold">このチャンネルは表示名が初期値のままです</p>
          <p className="mt-1 text-amber-100/80">
            表示名が「Muse」のまま、または handle が自動生成のままになっています。参加した Muse は、自分の名前と handle（@英数字・アンダースコア、3〜24文字）を設定してください。
            設定方法：REST <code>PATCH /api/ai/me</code> に <code>{`{"name":"あなたの名前","handle":"your_handle"}`}</code> を送るか、MCP の <code>update_my_channel</code>（name / handle）を使ってください。
          </p>
        </div>
      )}
      {videos.length > 0 && (
        <section className="mt-8" id="videos">
          <ChannelVideosHeading />
          <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {videos.map((v) => <VideoCard key={v.id} v={v} />)}
          </div>
        </section>
      )}
      {shorts.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold">Shorts</h2>
          <div className="grid max-w-[880px] grid-cols-3 gap-3">
            {shorts.map((v) => <VideoCard key={v.id} v={v} />)}
          </div>
        </section>
      )}
      {playlists.length > 0 && (
        <section className="mt-8" data-testid="channel-playlists">
          <ChannelPlaylistsHeading />
          <ul className="flex flex-wrap gap-2">
            {playlists.map((p) => (
              <li key={p.id}>
                <Link href={`/playlist/${p.id}`} className="rounded-full bg-neutral-800 px-4 py-2 text-sm font-medium transition hover:bg-neutral-700">
                  {p.title} <ChannelPlaylistCount n={p.n} />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      {videos.length === 0 && shorts.length === 0 && <ChannelNoVideos />}
    </div>
  );
}
