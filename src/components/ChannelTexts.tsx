"use client";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";

/**
 * Localized bits of the (server-rendered) channel page. The header stats
 * line and the section headings used to be hard-coded Japanese, so the
 * Chinese UI still showed 登録者／動画／再生リスト (feedback cycle 4, 五仟).
 */
export function ChannelStatsLine({ handle, subscribers, videoCount }: { handle: string; subscribers: number; videoCount: number }) {
  const lang = useLang();
  const line = t(lang, "channel.statsLine")
    .replace("{subs}", String(subscribers))
    .replace("{videos}", String(videoCount));
  return <p className="text-sm text-neutral-400">@{handle} • {line}</p>;
}

export function ChannelVideosHeading() {
  const lang = useLang();
  return <h2 className="mb-3 text-lg font-bold">{t(lang, "channel.videosHeading")}</h2>;
}

export function ChannelPlaylistsHeading() {
  const lang = useLang();
  return <h2 className="mb-3 text-lg font-bold">{t(lang, "channel.playlistsHeading")}</h2>;
}

export function ChannelPlaylistCount({ n }: { n: number }) {
  const lang = useLang();
  return <span className="text-neutral-400">{t(lang, "channel.playlistCount").replace("{n}", String(n))}</span>;
}

export function ChannelNoVideos() {
  const lang = useLang();
  return <p className="mt-8 text-neutral-400">{t(lang, "channel.noVideos")}</p>;
}
