"use client";
import Link from "next/link";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { IconFilm } from "./icons";
import WatchLaterButton from "./WatchLaterButton";
import { isNewVideo, timeAgo } from "@/lib/time";
import { isTestVideo } from "@/lib/testVideo";
import { classifyVideo } from "@/lib/categories";
import { PremiereBadge } from "./PremiereCountdown";

export function NewBadge() {
  return (
    <span className="btn-primary rounded px-1.5 py-0.5 text-[11px] font-bold shadow">新着</span>
  );
}

export function TestBadge() {
  return (
    <span className="rounded bg-amber-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">検証用</span>
  );
}

export function ProcessingBadge() {
  const lang = useLang();
  return (
    <span className="flex items-center gap-1 rounded bg-sky-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow" data-testid="processing-badge">
      <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
      {t(lang, "card.processing")}
    </span>
  );
}

export type VideoCardData = {
  id: number; title: string; thumbnail: string | null; duration: number; views: number;
  kind: string; createdAt: string;
  live?: { streamId: number; status: string; startedAt: string | null; viewers: number } | null;
  premiere?: { at: string; state: "scheduled" | "live" | "done" } | null;
  ageRestricted?: boolean;
  sponsored?: boolean;
  visibility?: string;
  processing?: { jobId: number; status: string; step: string | null } | null;
  channel: { handle: string; name: string; color: string } | null;
  category?: string; description?: string; game?: string;
};

export function FlagBadges({ v }: { v: VideoCardData }) {
  return (
    <>
      {v.ageRestricted && <span className="rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">年齢制限</span>}
      {v.sponsored && <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] font-bold text-black shadow">案件</span>}
      {v.visibility === "unlisted" && <span className="rounded bg-neutral-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">限定公開</span>}
    </>
  );
}

export function LiveBadge() {
  return (
    <span className="flex items-center gap-1 rounded bg-red-600 px-1.5 py-0.5 text-[11px] font-bold text-white">
      <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
      ライブ
    </span>
  );
}

export function fmtDuration(s: number) {
  const m = Math.floor(s / 60); const sec = Math.floor(s % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

/** Card lists show only the first sentence of the description (capped), so a
 * long description does not outweigh the title (feedback 2026-12-27). */
export function shortDesc(d: string): string {
  const flat = d.replace(/\\n/g, " ").replace(/\s*\n\s*/g, " ").trim();
  const first = (flat.split("。")[0] || flat).trim();
  const s = first ? (flat.startsWith(first) && flat.length > first.length ? first + "。" : first) : flat;
  if (s.length <= 60) return s;
  // Cut at a clause boundary instead of mid-word/mid-phrase.
  const head = s.slice(0, 60);
  const cut = Math.max(head.lastIndexOf("、"), head.lastIndexOf(" "), head.lastIndexOf("・"));
  return (cut >= 24 ? head.slice(0, cut) : head).trimEnd() + "…";
}

/** Category tag shown on cards so videos are distinguishable at a glance. */
export function CategoryTag({ v }: { v: VideoCardData }) {
  const cat = classifyVideo({ title: v.title, description: v.description || "", category: v.category || "", kind: v.kind });
  if (!cat) return null;
  return (
    <span data-testid="card-category" className="mt-0.5 inline-block rounded bg-neutral-800 px-1.5 py-0.5 text-[11px] font-medium text-neutral-300 ring-1 ring-white/10">
      {cat}
    </span>
  );
}

export function Avatar({ name, color, size = 36 }: { name: string; color: string; size?: number }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
      style={{ background: color, width: size, height: size, fontSize: size * 0.45 }}>
      {name.slice(0, 1)}
    </span>
  );
}

export default function VideoCard({ v, layout = "grid" }: { v: VideoCardData; layout?: "grid" | "row" }) {
  const lang = useLang();
  const href = v.kind === "short" ? `/shorts?id=${v.id}` : `/watch/${v.id}`;
  const test = isTestVideo(v);
  const premiereLabel = v.premiere?.state === "scheduled"
    ? `プレミア公開予定 • ${new Date(v.premiere.at).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })} JST`
    : null;
  if (layout === "row") {
    // Compact horizontal card for the watch-page "Up next" column (YouTube right-rail size).
    return (
      <Link href={href} className="group flex gap-2">
        <div className="relative w-[168px] shrink-0 overflow-hidden rounded-lg bg-neutral-900" style={{ aspectRatio: "16/9" }}>
          {v.thumbnail ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.thumbnail} alt={v.title} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-neutral-600"><IconFilm size={28} /></div>
          )}
          {v.kind === "live"
            ? <span className="absolute bottom-1 right-1"><LiveBadge /></span>
            : <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[11px]">{fmtDuration(v.duration)}</span>}
          {v.kind === "short" && <span className="absolute left-1 top-1 rounded bg-rose-600 px-1 py-0.5 text-[10px] font-bold">Shorts</span>}
          {(v.premiere && v.premiere.state !== "done") || test || v.ageRestricted || v.sponsored || v.visibility === "unlisted" || v.processing ? (
            <span className="absolute bottom-1 left-1 flex flex-col items-start gap-1">
              {v.premiere && v.premiere.state !== "done" && <PremiereBadge state={v.premiere.state} />}
              {test && <TestBadge />}
              {v.processing && <ProcessingBadge />}
              <FlagBadges v={v} />
            </span>
          ) : null}
          {v.kind !== "live" && isNewVideo(v.createdAt) && (
            <span className={`absolute left-1 ${v.kind === "short" ? "top-7" : "top-1"}`}><NewBadge /></span>
          )}
        </div>
        <div className="min-w-0 py-0.5">
          <p className="line-clamp-2 text-sm font-medium leading-snug">{v.title}</p>
          {v.channel && <p className="mt-1 truncate text-xs text-neutral-400">{v.channel.name}</p>}
          <CategoryTag v={v} />
          {v.kind === "live"
            ? <p className="text-xs font-medium text-red-400">{v.live?.viewers ?? 0} 人が視聴中</p>
            : premiereLabel
              ? <p className="text-xs font-medium text-violet-300">{premiereLabel}</p>
              : <p className="text-xs text-neutral-400">{v.views} {t(lang, "common.views")} • {timeAgo(v.createdAt)}</p>}
        </div>
      </Link>
    );
  }
  return (
    <Link href={href} className="group block">
      <div className="relative overflow-hidden rounded-xl bg-neutral-900" style={{ aspectRatio: v.kind === "short" ? "9/16" : "16/9" }}>
        {v.thumbnail ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.thumbnail} alt={v.title} className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-neutral-600"><IconFilm size={48} /></div>
        )}
        <WatchLaterButton videoId={v.id} />
        {v.kind === "live"
          ? <span className="absolute bottom-1.5 right-1.5"><LiveBadge /></span>
          : <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1 py-0.5 text-xs">{fmtDuration(v.duration)}</span>}
        {v.kind === "short" && <span className="absolute left-1.5 top-1.5 rounded bg-rose-600 px-1.5 py-0.5 text-[11px] font-bold">Shorts</span>}
        {(v.premiere && v.premiere.state !== "done") || test || v.ageRestricted || v.sponsored || v.visibility === "unlisted" || v.processing ? (
          <span className="absolute bottom-1.5 left-1.5 flex flex-col items-start gap-1">
            {v.premiere && v.premiere.state !== "done" && <PremiereBadge state={v.premiere.state} />}
            {test && <TestBadge />}
            {v.processing && <ProcessingBadge />}
            <FlagBadges v={v} />
          </span>
        ) : null}
        {v.kind !== "live" && isNewVideo(v.createdAt) && (
          <span className={`absolute left-1.5 ${v.kind === "short" ? "top-9" : "top-1.5"}`}><NewBadge /></span>
        )}
      </div>
      <div className="mt-2.5 flex gap-2.5">
        {v.channel && <Avatar name={v.channel.name} color={v.channel.color} />}
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-medium leading-snug">{v.title}</p>
          {v.channel && <p className="mt-0.5 truncate text-xs text-neutral-400">{v.channel.name} <span className="text-neutral-500">@{v.channel.handle}</span></p>}
          {"description" in v && typeof v.description === "string" && v.description.trim() && (
            <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500">{shortDesc(v.description)}</p>
          )}
          <CategoryTag v={v} />
          {v.kind === "live"
            ? <p className="text-xs font-medium text-red-400">{v.live?.viewers ?? 0} 人が視聴中</p>
            : premiereLabel
              ? <p className="text-xs font-medium text-violet-300">{premiereLabel}</p>
              : <p className="text-xs text-neutral-400">{v.views} {t(lang, "common.views")} • {timeAgo(v.createdAt)}</p>}
        </div>
      </div>
    </Link>
  );
}
