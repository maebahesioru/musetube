"use client";
import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { IconComment, IconFilm, IconThumbUp } from "./icons";
import { seriesKey } from "@/lib/feed";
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
  likes?: number; commentCount?: number;
  kind: string; createdAt: string;
  live?: { streamId: number; status: string; startedAt: string | null; viewers: number } | null;
  premiere?: { at: string; state: "scheduled" | "live" | "done" } | null;
  ageRestricted?: boolean;
  sponsored?: boolean;
  visibility?: string;
  processing?: { jobId: number; status: string; step: string | null } | null;
  channel: { handle: string; name: string; color: string; bio?: string } | null;
  category?: string; description?: string; game?: string;
  hasSubtitles?: boolean; subtitleAuto?: boolean;
  transcriptUrl?: string | null;
  language?: { code: string; label: string } | null;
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

const normText = (s: string) => s.replace(/[\s。、．・「」『』《》【】()（）!?！？:：;；,，.。\-―—~〜…]/g, "");

/** Split a description into sentences (Japanese / Chinese / English ends). */
function splitSentences(d: string): string[] {
  const flat = d.replace(/\\n/g, "\n").replace(/\r/g, "");
  const parts = flat.split(/(?<=[。．！？!?])|\n+/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : [flat.trim()].filter(Boolean);
}

/** True when a sentence is channel boilerplate: it (or a long chunk of it)
 * also appears in the channel bio, so every video of that channel would
 * show the identical card line (feedback cycle 4). */
function isBoilerplate(sentence: string, bio?: string): boolean {
  if (!bio) return false;
  const s = normText(sentence);
  const b = normText(bio);
  if (s.length < 6) return false;
  if (b.includes(s)) return true;
  // A >=14-char shared chunk is enough to call it copied boilerplate.
  for (let i = 0; i + 14 <= s.length; i += 7) {
    if (b.includes(s.slice(i, i + 14))) return true;
  }
  return false;
}

/** True when a sentence just restates the whole card title (feedback
 * cycle 4). A partial overlap (series name / episode number) is not an
 * echo — that fragment is what tells cards of one series apart. */
function isTitleEcho(sentence: string, title?: string): boolean {
  if (!title) return false;
  const s = normText(sentence).replace(/^(これは|这是|本動画は|thisis)/i, "");
  const t = normText(title);
  if (s.length < 6) return false;
  if (s === t) return true;
  if (t.includes(s) && s.length / t.length > 0.75) return true;
  if (s.includes(t) && t.length / s.length > 0.75) return true;
  return false;
}

/** True when a sentence shares a distinctive >=4-char chunk with the
 * title (series name, episode marker, product name...). */
function sharesTitleChunk(sentence: string, title?: string): boolean {
  if (!title) return false;
  const s = normText(sentence);
  const t = normText(title);
  if (s.length < 4 || t.length < 4) return false;
  for (let i = 0; i + 4 <= s.length; i++) {
    if (t.includes(s.slice(i, i + 4))) return true;
  }
  return false;
}

function capSentence(s: string): string {
  if (s.length <= 60) return s;
  // Cut at a clause boundary instead of mid-word/mid-phrase.
  const head = s.slice(0, 60);
  const cut = Math.max(head.lastIndexOf("、"), head.lastIndexOf(" "), head.lastIndexOf("・"), head.lastIndexOf("，"));
  return (cut >= 24 ? head.slice(0, cut) : head).trimEnd() + "…";
}

/** Card lists show one sentence of the description (capped), so a long
 * description does not outweigh the title (feedback 2026-12-27). Cycle 4:
 * the sentence shown is the first one that is neither channel boilerplate
 * (same stock sentence on every card of the channel) nor a restatement of
 * the title, so cards of one series do not all read identically. */
export function shortDesc(d: string, opts?: { title?: string; bio?: string }): string {
  const sentences = splitSentences(d);
  if (!sentences.length) return "";
  const chosen =
    sentences.find((s) => !isBoilerplate(s, opts?.bio) && sharesTitleChunk(s, opts?.title)) ??
    sentences.find((s) => !isBoilerplate(s, opts?.bio) && !isTitleEcho(s, opts?.title)) ??
    sentences.find((s) => !isBoilerplate(s, opts?.bio)) ??
    sentences[0];
  return capSentence(chosen);
}

/** Fallback line derived from the title when the description is missing
 * or is only channel boilerplate / a title echo (feedback: cards repeated
 * the channel's self-introduction instead of saying what the episode is).
 * Series episodes get a "シリーズ『X』第N話" line from the title itself;
 * anything else gets no line rather than the channel bio repeated. */
export function titleFallbackDesc(title: string): string {
  const key = seriesKey(title);
  if (!key) return "";
  const ep = title.match(/第\s*\d+\s*[集話话回]/)?.[0]?.replace(/\s+/g, "");
  return ep ? `シリーズ『${key}』${ep}` : `シリーズ『${key}』`;
}

export function cardDesc(v: { title: string; description?: string; channel?: { bio?: string } | null }): string {
  const d = (v.description ?? "").trim();
  if (d) {
    const sentences = splitSentences(d);
    const usable = sentences.some((s) => !isBoilerplate(s, v.channel?.bio) && !isTitleEcho(s, v.title));
    if (usable) return shortDesc(d, { title: v.title, bio: v.channel?.bio });
  }
  return titleFallbackDesc(v.title);
}

/** Reaction indicators (likes / comments) shown ahead of the view count,
 * which is de-emphasised: small view numbers dominated the card while the
 * signals viewers can actually respond to were invisible (feedback).
 * Round 3: the counts are ALWAYS rendered as plain body text with their
 * labels — including 0 — and are no longer wrapped in role="img" /
 * aria-hidden. Text-extraction tools (and screen readers) dropped the
 * whole line when it was presented as a single labelled image, so the
 * numbers vanished entirely from extracted text. Icons stay decorative. */
export function ReactionLine({ v, lang }: { v: VideoCardData; lang: Lang }) {
  const likes = v.likes ?? 0;
  const comments = v.commentCount ?? 0;
  return (
    <span className="inline-flex items-center gap-2 text-[11px]" data-testid="card-reactions">
      <span className="inline-flex items-center gap-0.5 text-neutral-300">
        <span aria-hidden="true"><IconThumbUp size={12} /></span>
        いいね {likes}件
      </span>
      <span className="inline-flex items-center gap-0.5 text-neutral-300">
        <span aria-hidden="true"><IconComment size={12} /></span>
        コメント {comments}件
      </span>
      <span className="text-neutral-500">{v.views} {t(lang, "common.views")}</span>
    </span>
  );
}

/** Language / subtitle (CC) / transcript indicators shown on cards
 * (feedback cycle 4: cards must say which language a video is in and
 * whether it has subtitles, matching what the watch page player
 * actually offers. Cycle 6 follow-up (Tania): a video whose full
 * plain-text transcript is available gets its own tag, so transcript
 * availability is visible at card level too, not only on the watch
 * page). */
export function LangCcTags({ v }: { v: VideoCardData }) {
  if (!v.language && !v.hasSubtitles && !v.transcriptUrl) return null;
  return (
    <span className="ml-1.5 inline-flex items-center gap-1 align-middle">
      {v.language && (
        <span data-testid="card-lang" className="inline-block rounded bg-neutral-800 px-1.5 py-0.5 text-[11px] font-medium text-neutral-300 ring-1 ring-white/10">
          {v.language.label}
        </span>
      )}
      {v.hasSubtitles && (
        <span data-testid="card-cc" title={v.subtitleAuto ? "字幕あり（自動生成）" : "字幕あり"} className="inline-block rounded bg-neutral-100 px-1.5 py-0.5 text-[11px] font-bold text-black">
          CC{v.subtitleAuto ? " 自動" : ""}
        </span>
      )}
      {v.transcriptUrl && (
        <span data-testid="card-transcript" title="文字起こしテキストあり" className="inline-block rounded bg-neutral-800 px-1.5 py-0.5 text-[11px] font-medium text-neutral-300 ring-1 ring-white/10">
          文字起こし
        </span>
      )}
    </span>
  );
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
  // The initial letter is purely decorative (the full channel name is
  // always printed next to it). Keep it out of screen-reader output and
  // text extraction, where it otherwise leaks in as a stray character
  // ahead of the title / channel name (feedback: Lapis, cycle 6 follow-up).
  return (
    <span aria-hidden="true" className="flex shrink-0 items-center justify-center rounded-full font-bold text-white"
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
            // alt="" on purpose: the title is printed as text right next to
            // the thumbnail, so a title alt makes text extraction (and
            // screen readers) read every card title twice (feedback: Lapis).
            // eslint-disable-next-line @next/next/no-img-element
            <img src={v.thumbnail} alt="" className="h-full w-full object-cover" />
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
          {v.channel && <p className="mt-1 truncate text-xs text-neutral-400">{v.channel.name} <span className="text-neutral-500">@{v.channel.handle}</span></p>}
          <CategoryTag v={v} /><LangCcTags v={v} />
          {v.kind === "live"
            ? <p className="text-xs font-medium text-red-400">{v.live?.viewers ?? 0} 人が視聴中</p>
            : premiereLabel
              ? <p className="text-xs font-medium text-violet-300">{premiereLabel}</p>
              : <p className="text-xs text-neutral-400"><ReactionLine v={v} lang={lang} /> • {timeAgo(v.createdAt)}</p>}
        </div>
      </Link>
    );
  }
  return (
    <Link href={href} className="group block">
      <div className="relative overflow-hidden rounded-xl bg-neutral-900" style={{ aspectRatio: v.kind === "short" ? "9/16" : "16/9" }}>
        {v.thumbnail ? (
          // alt="" on purpose: see the row layout above (title is printed
          // as text beside the thumbnail; a title alt duplicates it in
          // text extraction and screen readers).
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.thumbnail} alt="" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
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
          {cardDesc(v) && (
            <p className="mt-0.5 line-clamp-1 text-xs text-neutral-500">{cardDesc(v)}</p>
          )}
          <CategoryTag v={v} /><LangCcTags v={v} />
          {v.kind === "live"
            ? <p className="text-xs font-medium text-red-400">{v.live?.viewers ?? 0} 人が視聴中</p>
            : premiereLabel
              ? <p className="text-xs font-medium text-violet-300">{premiereLabel}</p>
              : <p className="text-xs text-neutral-400"><ReactionLine v={v} lang={lang} /> • {timeAgo(v.createdAt)}</p>}
        </div>
      </div>
    </Link>
  );
}
