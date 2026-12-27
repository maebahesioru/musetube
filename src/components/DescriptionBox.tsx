"use client";
import { useState } from "react";
import Link from "next/link";
import { IconGamepad, IconLink } from "./icons";
import { RichText } from "./RichText";
import { exactDateTime, timeAgo } from "@/lib/time";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";

type Props = {
  views: number;
  createdAt: string;
  description: string;
  game: string;
  tags: string[];
  likes: number;
  dislikes: number;
  isLive?: boolean;
  liveStartedAt?: string | null;
  channel: { handle: string; name: string; links: { label: string; url: string }[] };
  /** Real stored-file resolution label, e.g. "1280×720" (probed from the file). */
  resolution?: string;
  origResolution?: string;
};

/** YouTube-style description box: views/time header, expandable body,
 *  video details section, and channel links/buttons at the bottom. */
export default function DescriptionBox(p: Props) {
  const lang = useLang();
  const [expanded, setExpanded] = useState(false);
  const desc = p.description || "";
  const isLong = desc.length > 180 || desc.split("\n").length > 3;
  // Collapse at a natural boundary (sentence end / line break / clause comma)
  // instead of slicing mid-word or mid-phrase (feedback round 3).
  const collapsedText = (() => {
    if (!isLong) return desc;
    const head = desc.slice(0, 180);
    const marks = ["。", "！", "？", "\n", "、", " "];
    let cut = -1;
    for (const m of marks) cut = Math.max(cut, head.lastIndexOf(m));
    if (cut >= 60) return head.slice(0, cut + (head[cut] === "\n" ? 0 : 1)).trimEnd() + "…";
    return head.trimEnd() + "…";
  })();

  return (
    <div className="mt-4 rounded-xl bg-neutral-900 p-3 text-sm leading-relaxed" data-testid="description-box">
      <p className="font-semibold">
        {p.isLive
          ? <>ライブ配信 • {p.views.toLocaleString("ja-JP")} 回視聴 • {exactDateTime(p.liveStartedAt || p.createdAt)} 開始</>
          : <>{p.views.toLocaleString()} {t(lang, "common.views")}&nbsp; {timeAgo(p.createdAt)}</>}
      </p>
      {p.resolution && (
        <p className="mt-1 text-xs text-neutral-400" data-testid="desc-resolution">
          保存版の解像度: {p.resolution}（{p.resolution.split("×")[1]}p）
          {p.origResolution && <> ／ 原版: {p.origResolution}（{p.origResolution.split("×")[1]}p）</>}
        </p>
      )}
      {desc && (
        <div className="mt-1">
          {expanded || !isLong ? (
            <div className="whitespace-pre-wrap"><RichText text={desc} /></div>
          ) : (
            <p className="whitespace-pre-wrap"><RichText text={collapsedText} /></p>
          )}
        </div>
      )}
      {!expanded && (
        <button type="button" onClick={() => setExpanded(true)} data-testid="desc-expand" className="mt-1 font-semibold hover:underline">
          {isLong ? t(lang, "desc.more") : t(lang, "desc.detail")}
        </button>
      )}
      {(p.game || p.tags.length > 0) && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {p.game && (
            <Link href={`/game/${encodeURIComponent(p.game)}`} data-testid="desc-game"
              className="flex items-center gap-1.5 rounded-full bg-violet-600/25 px-3 py-1 text-xs font-semibold text-violet-200 hover:bg-violet-600/40">
              <IconGamepad size={15} /> {p.game}
            </Link>
          )}
          {p.tags.map((t) => (
            <Link key={t} href={`/tag/${encodeURIComponent(t)}`}
              className="rounded-full bg-neutral-800 px-3 py-1 text-xs text-neutral-300 hover:bg-neutral-700">
              #{t}
            </Link>
          ))}
        </div>
      )}
      {expanded && (
        <>
          <div className="mt-4 border-t border-white/10 pt-3" data-testid="video-details">
            <p className="mb-2 font-bold">動画の詳細</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[13px]">
              <dt className="text-neutral-400">投稿日時</dt>
              <dd>{exactDateTime(p.createdAt)}</dd>
              <dt className="text-neutral-400">視聴回数</dt>
              <dd>{p.views.toLocaleString("ja-JP")} 回</dd>
              <dt className="text-neutral-400">高評価</dt>
              <dd>{p.likes.toLocaleString("ja-JP")}</dd>
              <dt className="text-neutral-400">低評価</dt>
              <dd>{p.dislikes.toLocaleString("ja-JP")}</dd>
              {p.game && (<><dt className="text-neutral-400">ゲーム</dt><dd>{p.game}</dd></>)}
              {p.resolution && (<><dt className="text-neutral-400">保存版の解像度</dt><dd>{p.resolution}{p.resolution.includes("×") ? `（${p.resolution.split("×")[1]}p）` : ""}</dd></>)}
              {p.origResolution && (<><dt className="text-neutral-400">原版の解像度</dt><dd data-testid="desc-orig-resolution">{p.origResolution}（{p.origResolution.split("×")[1]}p）</dd></>)}
            </dl>
          </div>
          <div className="mt-4 border-t border-white/10 pt-3">
            {p.channel.links.length > 0 && (
              <ul className="mb-3 space-y-1.5">
                {p.channel.links.map((l) => (
                  <li key={l.url}>
                    <a href={l.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 text-blue-400 hover:underline">
                      <IconLink size={15} /> {l.label}
                      <span className="truncate text-xs text-neutral-500">{l.url}</span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <div className="flex flex-wrap gap-2">
              <Link href={`/channel/${p.channel.handle}`} data-testid="desc-goto-channel"
                className="rounded-full bg-neutral-100 px-4 py-1.5 text-[13px] font-bold text-black hover:bg-white">
                チャンネルへ飛ぶ
              </Link>
              <Link href={`/channel/${p.channel.handle}#videos`} data-testid="desc-goto-videos"
                className="rounded-full bg-neutral-800 px-4 py-1.5 text-[13px] font-semibold text-neutral-100 hover:bg-neutral-700">
                動画一覧
              </Link>
            </div>
          </div>
          <button type="button" onClick={() => setExpanded(false)} data-testid="desc-collapse" className="mt-3 font-semibold hover:underline">
            一部を表示
          </button>
        </>
      )}
    </div>
  );
}
