"use client";
import { useEffect, useMemo, useState } from "react";
import VideoCard, { type VideoCardData } from "./VideoCard";
import { IconBolt } from "./icons";
import { CHIPS, classifyVideo, isCategoryName, isIntroVideo } from "@/lib/categories";
import { spreadByChannel, spreadByChannelAndSeries, collapseSeries, groupLanguageVersions, groupExactDuplicates, diversifyFeed, spreadIntros, applyChannelCapWithBackfill } from "@/lib/feed";
import Link from "next/link";
import { getHistory, useStoreTick } from "@/lib/store";
import { t, type Lang } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";

type V = VideoCardData & { description: string; category: string; versions?: V[] };

/**
 * Fold exact duplicates across suffix handles (Amelia / David: the same
 * self-introduction posted from ayu_shiromuse / 2 / 3) into one card,
 * then fold multilingual versions as before. The duplicate copies stay
 * linked from the representative card's versions row; nothing is
 * hidden or deleted.
 */
export function foldDuplicatesAndLanguages(items: V[], lang: Lang): V[] {
  const dupReps = groupExactDuplicates(items).map((g) => ({ ...g.rep, versions: g.versions }));
  return groupLanguageVersions(dupReps, lang).map((g) => ({
    ...g.rep,
    versions: g.versions.flatMap((rep) => rep.versions ?? [rep]),
  }));
}

/** Links to the other versions folded into this card (feedback
 * cycle 6: multilingual versions grouped into one card). Same-language
 * entries are not translations but duplicate posts of the same work
 * from another channel (e.g. the three channels all named シロ):
 * those chips carry the channel handle — and the row heading changes
 * — so same-titled, same-named posts can be told apart (feedback
 * cycle 6 follow-up, Tania: 同名「シロ」の見分け). */
function VersionsRow({ v, lang }: { v: V; lang: Lang }) {
  const others = (v.versions ?? []).filter((o) => o.id !== v.id);
  if (!others.length) return null;
  const isCopy = (o: V) => (o.language?.code ?? "") === (v.language?.code ?? "");
  const allCopies = others.every(isCopy);
  const labelCount = new Map<string, number>();
  for (const o of others) {
    const l = o.language?.label ?? "";
    labelCount.set(l, (labelCount.get(l) ?? 0) + 1);
  }
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-testid="card-versions">
      <span className="text-[11px] text-neutral-500">{t(lang, allCopies ? "feed.sameWorkCopies" : "feed.otherVersions")}:</span>
      {others.map((o) => {
        const label = o.language?.label ?? o.title.slice(0, 12);
        const dup = (labelCount.get(o.language?.label ?? "") ?? 0) > 1;
        const suffix = isCopy(o) && o.channel?.handle
          ? ` ・@${o.channel.handle}`
          : dup ? ` ・${o.title.slice(0, 10)}` : "";
        return (
          <Link
            key={o.id}
            href={o.kind === "short" ? `/shorts?id=${o.id}` : `/watch/${o.id}`}
            title={o.channel ? `${o.title}（${o.channel.name} @${o.channel.handle}）` : o.title}
            className="rounded bg-neutral-800 px-1.5 py-0.5 text-[11px] font-medium text-neutral-300 ring-1 ring-white/10 hover:bg-neutral-700"
          >
            {label}{suffix}
          </Link>
        );
      })}
    </div>
  );
}

function VideoGrid({ items, lang }: { items: V[]; lang: Lang }) {
  return (
    <div className="grid grid-cols-1 gap-x-4 gap-y-8 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((v) => (
        <div key={v.id}>
          <VideoCard v={v} />
          <VersionsRow v={v} lang={lang} />
        </div>
      ))}
    </div>
  );
}

function ShortsShelf({ items, limit, allCount, lang }: { items: V[]; limit?: number; allCount?: number; lang: Lang }) {
  if (items.length === 0) return null;
  const shown = limit ? items.slice(0, limit) : items;
  const total = allCount ?? items.length;
  return (
    <section className="my-8">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold"><span className="text-rose-500"><IconBolt size={21} /></span> Shorts</h2>
      <div className="grid max-w-[880px] grid-cols-3 gap-3">
        {shown.map((v) => (
          <div key={v.id}>
            <VideoCard v={v} />
            <VersionsRow v={v} lang={lang} />
          </div>
        ))}
      </div>
      {limit && total > shown.length && (
        <p className="mt-3 text-sm">
          <Link href="/shorts" className="text-blue-400 hover:underline">{t(lang, "shorts.seeAll").replace("{n}", String(total))}</Link>
        </p>
      )}
    </section>
  );
}

/**
 * YouTube-style home feed: category chips on top; default layout is
 * one row of videos -> Shorts shelf (3 across) -> more videos.
 * Chips actually filter: categories via explicit category / keyword inference,
 * 視聴済み via local watch history, 新しい動画の発見 = unwatched shuffled.
 */
const CHIP_LABEL: Record<string, (lang: Lang) => string> = {
  "すべて": (l) => t(l, "feed.chipAll"),
  "最近アップロードされた動画": (l) => t(l, "feed.chipRecent"),
  "視聴済み": (l) => t(l, "feed.chipWatched"),
  "新しい動画の発見": (l) => t(l, "feed.chipDiscover"),
  "自己紹介以外": (l) => t(l, "feed.chipNonIntro"),
};
export default function HomeFeed({ videos, shorts, backfill, initialChip, initialLang, allLangs, extraPool }: { videos: V[]; shorts: V[]; backfill?: V[]; initialChip?: string; initialLang?: Lang; allLangs?: { code: string; label: string }[]; extraPool?: V[] }) {
  const lang = useLang(initialLang);
  const [chip, setChip] = useState(initialChip && CHIPS.includes(initialChip) ? initialChip : "すべて");
  // Server-rendered category links (/?chip=…) land here: follow the prop
  // when it changes so category navigation works without a full remount.
  useEffect(() => {
    if (initialChip && CHIPS.includes(initialChip)) setChip(initialChip);
  }, [initialChip]);
  const [shuffleSeed, setShuffleSeed] = useState(0);
  useStoreTick();
  const watchedIds = useMemo(() => new Set(getHistory().map((h) => h.id)), [chip]);

  // Language / subtitle discovery filters (feedback: Pipa asked for a
  // language filter and a visible path to subtitled videos). Applied on
  // top of every chip view, including the default layout.
  const [langCode, setLangCode] = useState("");
  const [ccOnly, setCcOnly] = useState(false);
  // Filter options come from the whole catalog when the server
  // provides them: deriving them from the rendered windows alone hid
  // languages whose only videos sit outside the windows, so they never
  // appeared in the filter on first paint (Tania, cycle 6 follow-up).
  const langOptions = useMemo(() => {
    if (allLangs?.length) return allLangs.map((l) => [l.code, l.label] as [string, string]);
    const m = new Map<string, string>();
    for (const v of [...videos, ...shorts]) if (v.language) m.set(v.language.code, v.language.label);
    return [...m.entries()];
  }, [videos, shorts, allLangs]);
  const anySubtitled = useMemo(() => [...videos, ...shorts, ...(extraPool ?? [])].some((v) => v.hasSubtitles), [videos, shorts, extraPool]);
  const poolVideos = useMemo(
    () => videos.filter((v) => (!langCode || v.language?.code === langCode) && (!ccOnly || v.hasSubtitles)),
    [videos, langCode, ccOnly],
  );
  const poolShorts = useMemo(
    () => shorts.filter((v) => (!langCode || v.language?.code === langCode) && (!ccOnly || v.hasSubtitles)),
    [shorts, langCode, ccOnly],
  );
  const discoverActive = langCode !== "" || ccOnly;

  // Catalog extras outside the rendered windows join the pool only
  // while a language / CC filter is active, so an active filter can
  // surface every matching video on the site (the default and chip
  // views keep their windowed pools unchanged).
  const extraVideos = useMemo(
    () => (extraPool ?? []).filter((v) => v.kind !== "short" && (!langCode || v.language?.code === langCode) && (!ccOnly || v.hasSubtitles)),
    [extraPool, langCode, ccOnly],
  );
  const extraShorts = useMemo(
    () => (extraPool ?? []).filter((v) => v.kind === "short" && (!langCode || v.language?.code === langCode) && (!ccOnly || v.hasSubtitles)),
    [extraPool, langCode, ccOnly],
  );

  // Multilingual grouping (feedback cycle 6): fold versions of the same
  // work into one representative card (preferring the UI language) with
  // links to the other versions. Disabled while an explicit language
  // filter is chosen — that list is already single-language by request.
  const groupPool = useMemo(() => {
    const fold = (items: V[]): V[] =>
      langCode ? items : foldDuplicatesAndLanguages(items, lang);
    const pv = discoverActive ? [...poolVideos, ...extraVideos] : poolVideos;
    const ps = discoverActive ? [...poolShorts, ...extraShorts] : poolShorts;
    return { videos: fold(pv), shorts: fold(ps) };
  }, [poolVideos, poolShorts, langCode, lang, discoverActive, extraVideos, extraShorts]);

  const select = (c: string) => {
    setChip(c);
    if (c === "新しい動画の発見") setShuffleSeed((s) => s + 1);
  };

  const filtered = useMemo(() => {
    if (chip === "すべて" && !discoverActive) return null;
    // "Recently uploaded" keeps the strict newest-first order (no spread).
    if (chip === "最近アップロードされた動画") return { videos: groupPool.videos, shorts: groupPool.shorts };
    if (chip === "すべて") return { videos: groupPool.videos, shorts: groupPool.shorts };
    let poolV = groupPool.videos;
    let poolS = groupPool.shorts;
    if (isCategoryName(chip)) {
      poolV = spreadByChannel(poolVideos.filter((v) => classifyVideo(v) === chip));
      poolS = spreadByChannel(poolShorts.filter((v) => classifyVideo(v) === chip));
    } else if (chip === "自己紹介以外") {
      poolV = spreadByChannel(poolVideos.filter((v) => !isIntroVideo(v)));
      poolS = spreadByChannel(poolShorts.filter((v) => !isIntroVideo(v)));
    } else if (chip === "視聴済み") {
      poolV = poolVideos.filter((v) => watchedIds.has(v.id));
      poolS = poolShorts.filter((v) => watchedIds.has(v.id));
    } else if (chip === "新しい動画の発見") {
      const unV = poolVideos.filter((v) => !watchedIds.has(v.id));
      const unS = poolShorts.filter((v) => !watchedIds.has(v.id));
      // deterministic shuffle by seed so it changes per click, stable per render
      const sh = <T,>(arr: T[]) => {
        const a = [...arr];
        let s = shuffleSeed * 2654435761 + 97;
        for (let i = a.length - 1; i > 0; i--) {
          s = (s * 1103515245 + 12345) % 2147483648;
          const j = s % (i + 1);
          [a[i], a[j]] = [a[j], a[i]];
        }
        return a;
      };
      poolV = sh(unV); poolS = sh(unS);
    }
    return { videos: poolV, shorts: poolS };
  }, [chip, groupPool, watchedIds, shuffleSeed, discoverActive]);

  // Default (newest) view: spread channels (and series) so one channel's
  // consecutive uploads do not fill the whole feed / Shorts shelf
  // (feedback cycle 4). The home Shorts shelf is capped at one row; the
  // full list lives on /shorts (cycle 4 follow-up: the shelf used to push
  // 8 same-channel Shorts ahead of most regular videos).
  const groupedVideos = useMemo(
    () => foldDuplicatesAndLanguages(videos, lang),
    [videos, lang],
  );
  const groupedShorts = useMemo(
    () => foldDuplicatesAndLanguages(shorts, lang),
    [shorts, lang],
  );
  // Backfill pool (older videos from outside the latest window),
  // language-grouped exactly like the main list. A group that folds
  // together with an in-window work (any shared version id) is dropped
  // so the same work never appears twice on the page.
  const groupedBackfill = useMemo(() => {
    if (!backfill?.length) return [] as V[];
    const windowVersionIds = new Set(groupedVideos.flatMap((g) => (g.versions ?? [g]).map((x) => x.id)));
    return foldDuplicatesAndLanguages(backfill, lang)
      .filter((g) => !(g.versions ?? [g]).some((x) => windowVersionIds.has(x.id)));
  }, [backfill, groupedVideos, lang]);
  // Per-channel cap (3, lowered from 6 in round 2) on the default home view (feedback: one prolific
  // channel's uploads — e.g. a run of article-summary videos — filled the
  // top even after spreading). Videos past the cap stay one click away in
  // the "recently uploaded" chip view, which is uncapped.
  // Round 4 (Genie): the cap is applied WITH spacer backfill — cutting a
  // non-intro spacer merged the intros around it (three in a row at the
  // tail) and shrank the feed, so a cut spacer is substituted at the
  // same position by an older non-intro from outside the window. The
  // intro positions (and the first-screen intro share) are unchanged.
  const spreadVideos = useMemo(() => {
    // Intros from different channels also spread (Genie): a run of
    // similar self-introductions in a row reads as spam.
    const spread = spreadIntros(diversifyFeed(spreadByChannelAndSeries(collapseSeries(groupedVideos))), isIntroVideo);
    return applyChannelCapWithBackfill(spread, 3, groupedBackfill, isIntroVideo).feed;
  }, [groupedVideos, groupedBackfill]);
  const spreadShorts = useMemo(() => spreadIntros(spreadByChannel(groupedShorts), isIntroVideo), [groupedShorts]);
  // Home shelf: at most ONE short per channel. A 3-item cap alone still
  // shows 3 videos from the same uploader when one channel owns almost
  // all Shorts, which reads as that channel's shelf (feedback cycle 4,
  // artemis-おもち / Beta). The full list on /shorts is unchanged.
  const homeShorts = useMemo(() => {
    const seen = new Set<string>();
    return spreadShorts.filter((v) => {
      const h = v.channel?.handle ?? "";
      if (seen.has(h)) return false;
      seen.add(h);
      return true;
    });
  }, [spreadShorts]);
  // Two rows of regular videos before the Shorts shelf: with only one row
  // the shelf visually dominated the top of the home feed for visitors
  // looking for regular videos (feedback cycle 4 follow-up).
  const firstRow = spreadVideos.slice(0, 8);
  const rest = spreadVideos.slice(8);

  return (
    <div>
      <div className="sticky top-14 z-30 -mx-4 bg-[#0f0f0f]/95 px-4 py-2.5 backdrop-blur">
        <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CHIPS.map((c) => (
            <button
              key={c} type="button" onClick={() => select(c)} aria-pressed={chip === c}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium transition ${chip === c ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-100 hover:bg-neutral-700"}`}
            >
              {CHIP_LABEL[c] ? CHIP_LABEL[c](lang) : c}
            </button>
          ))}
        </div>
        {(langOptions.length > 1 || anySubtitled) && (
          <div className="mt-2 flex items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-testid="lang-filter-row">
            <span className="shrink-0 text-xs font-semibold text-neutral-400">{t(lang, "feed.langLabel")}</span>
            <button
              type="button" onClick={() => setLangCode("")} aria-pressed={langCode === ""}
              className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${langCode === "" ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-100 hover:bg-neutral-700"}`}
            >
              {t(lang, "feed.chipAll")}
            </button>
            {langOptions.map(([code, label]) => (
              <button
                key={code} type="button" onClick={() => setLangCode(code)} aria-pressed={langCode === code} data-testid={`lang-filter-${code}`}
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium transition ${langCode === code ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-100 hover:bg-neutral-700"}`}
              >
                {label}
              </button>
            ))}
            {anySubtitled && (
              <button
                type="button" onClick={() => setCcOnly((x) => !x)} aria-pressed={ccOnly} data-testid="cc-only-toggle"
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold transition ${ccOnly ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-100 hover:bg-neutral-700"}`}
              >
                CC ・ {t(lang, "feed.ccOnly")}
              </button>
            )}
          </div>
        )}
      </div>

      {!filtered && (
        <>
          <div className="pt-2"><VideoGrid items={firstRow} lang={lang} /></div>
          <ShortsShelf items={homeShorts} limit={3} allCount={spreadShorts.length} lang={lang} />
          {rest.length > 0 && <VideoGrid items={rest} lang={lang} />}
          {videos.length === 0 && shorts.length === 0 && (
            <p className="py-10 text-center text-neutral-400">{t(lang, "home.noVideos")}</p>
          )}
        </>
      )}

      {filtered && (
        <div className="pt-2">
          {filtered.videos.length === 0 && filtered.shorts.length === 0 ? (
            <p className="py-10 text-center text-neutral-400">
              {t(lang, "feed.noMatch").replace("{chip}", CHIP_LABEL[chip] ? CHIP_LABEL[chip](lang) : chip)}
              {chip === "視聴済み" && t(lang, "feed.watchedEmptyNote")}
            </p>
          ) : (
            <>
              <VideoGrid items={filtered.videos} lang={lang} />
              <ShortsShelf items={filtered.shorts} lang={lang} />
            </>
          )}
        </div>
      )}
    </div>
  );
}
