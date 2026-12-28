/**
 * Feed ordering helpers (feedback cycle 4): in the newest feed and the
 * Shorts shelf, one channel uploading many videos in a row used to fill
 * the whole screen with that single channel. spreadByChannel reorders a
 * newest-first list so the same channel never appears twice in a row
 * when any other channel's video is still waiting, while keeping each
 * channel's own videos in their original (newest-first) order.
 */
export function spreadByChannel<T extends { channel?: { handle?: string } | null }>(items: T[]): T[] {
  const rest = [...items];
  const out: T[] = [];
  let lastHandle: string | null = null;
  while (rest.length > 0) {
    let idx = rest.findIndex((v) => (v.channel?.handle ?? null) !== lastHandle);
    if (idx < 0) idx = 0; // only one channel left: keep the remaining order
    const [next] = rest.splice(idx, 1);
    out.push(next);
    lastHandle = next.channel?.handle ?? null;
  }
  return out;
}

/**
 * Series key from a title: everything before the episode marker
 * (第N集／第N話／第N话／第N回). Episodes of one series uploaded in a burst
 * otherwise sit next to each other in the newest feed even after channel
 * spreading, because the interleaved videos run out (feedback cycle 4:
 * episodes 5-4-3 of one drama in a row on the home feed).
 */
export function seriesKey(title: string): string | null {
  const m = title.match(/^(.*?)[\s　]*第\s*\d+\s*[集話话回]/);
  const key = m?.[1]?.replace(/[《「『]/g, "").trim();
  return key ? key : null;
}

/**
 * Collapse each series to its newest episode only. Spreading alone still
 * showed every episode of a series on the home feed (interleaved with
 * other videos), which reads as the series occupying the feed (feedback
 * cycle 4 follow-up, ジャーヴィス). The representative card leads to the
 * watch page, whose series panel (moved above the description) carries
 * the path to episode 1 and the full episode list.
 */
export function collapseSeries<T extends { title: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((v) => {
    const key = seriesKey(v.title);
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Multilingual-version grouping (feedback cycle 6, Jaya Johnson's Muse /
 * Niuniu): the newest feed filled up with the same work uploaded once per
 * language (e.g. one channel's Musepedia summaries in ja/en/nl), burying
 * discovery. There is NO stored "same work" / group id in the data, so
 * grouping uses only strong, conservative signals and never merges on a
 * guess:
 *
 *  - same channel, same kind, and durations within max(6s, 15%), AND
 *  - either the normalized full titles are identical, OR
 *  - the normalized title heads (text before ":" / "：") are identical,
 *    the head contains a distinctive Latin word (>= 4 letters — in
 *    practice the shared proper noun of the work, e.g. "WerkTalent
 *    Stadion", "Efteling", "TivoliVredenburg"), and neither title's
 *    suffix carries an episode / part marker (Part 2, Vol.3, 第N話…)
 *    that would mark it as a sequel rather than a version.
 *
 * Note: the language detector only distinguishes ja/zh/ko/en — every
 * other Latin-script language (Dutch, German, …) is labelled "en" — so
 * "detected languages differ" cannot be required: an en/nl pair of the
 * same work usually carries the SAME detected code. The shared proper-
 * noun head + near-equal duration is the discriminating signal.
 *
 * Known limitation, by design: versions whose title head is written only
 * in kana/kanji (e.g. 「エフテリング：…」 vs "Efteling: …") share no
 * Latin head and are NOT grouped — a kana-to-Latin transliteration match
 * would false-positive. Those versions still appear as separate cards;
 * grouping them reliably needs an uploader-supplied group id (future
 * work), not a heuristic.
 */
export type LanguageGroupable = {
  title: string;
  duration: number;
  kind: string;
  channel?: { handle?: string } | null;
  language?: { code: string } | null;
};

const normTitleText = (s: string) =>
  s.toLowerCase().replace(/[\s　・、。，．「」『』《》【】()（）\[\]!！?？,，:：;；\-―—~〜…/／|｜]/g, "");

export function titleHeadKey(title: string): string | null {
  const head = (title.split(/[:：|｜]/)[0] ?? title).trim();
  const norm = normTitleText(head);
  if (norm.length < 4) return null;
  // A distinctive Latin word is required: purely kana/kanji heads are
  // transliterations that cannot be matched safely across languages.
  if (!/[a-z]{4,}/.test(norm)) return null;
  return norm;
}

function isSameWorkMultilingual(a: LanguageGroupable, b: LanguageGroupable): boolean {
  if (a.kind !== b.kind) return false;
  const ha = a.channel?.handle ?? "";
  if (!ha || ha !== (b.channel?.handle ?? "")) return false;
  const maxDur = Math.max(a.duration, b.duration);
  if (Math.abs(a.duration - b.duration) > Math.max(6, maxDur * 0.15)) return false;
  if (normTitleText(a.title) === normTitleText(b.title)) return true;
  const ka = titleHeadKey(a.title);
  if (!ka || ka !== titleHeadKey(b.title)) return false;
  // A part/episode marker in either suffix means sequel, not version.
  const suffix = (t: string) => t.split(/[:：|｜]/).slice(1).join(":");
  const EPISODE_MARKER = /part|vol\.?|episode|ep\.?\s*\d|#\s*\d|第\s*\d|その\s*\d/i;
  if (EPISODE_MARKER.test(suffix(a.title)) || EPISODE_MARKER.test(suffix(b.title))) return false;
  return true;
}

export interface LanguageGroup<T> {
  rep: T;
  versions: T[];
}

/**
 * Collapse multilingual versions of one work into a single group.
 * The representative prefers the version matching `prefLang` (the UI
 * language), otherwise the earliest (newest-first input: the newest)
 * member. Groups keep the representative's position in the input order.
 */
export function groupLanguageVersions<T extends LanguageGroupable>(items: T[], prefLang?: string): LanguageGroup<T>[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (isSameWorkMultilingual(items[i], items[j])) parent[find(j)] = find(i);
    }
  }
  const byRoot = new Map<number, number[]>();
  items.forEach((_, i) => {
    const r = find(i);
    const arr = byRoot.get(r) ?? [];
    arr.push(i);
    byRoot.set(r, arr);
  });
  const groups: LanguageGroup<T>[] = [];
  for (const idxs of byRoot.values()) {
    const members = idxs.map((i) => items[i]);
    const rep =
      (prefLang ? members.find((v) => v.language?.code === prefLang) : undefined) ?? members[0];
    groups.push({ rep, versions: members });
  }
  groups.sort((g1, g2) => items.indexOf(g1.rep) - items.indexOf(g2.rep));
  return groups;
}

/**
 * Exact-duplicate collapse across suffix handles (feedback cycle 6,
 * Amelia / David): the same self-introduction uploaded once per
 * near-identical account — handles that differ only by trailing digits
 * (e.g. ayu_shiromuse / ayu_shiromuse2 / ayu_shiromuse3, all named シロ)
 * with the identical title AND description. Production inventory
 * (2026-12-29): exactly one such family — videos 93/94/95
 * 「はじめまして、シロやよ」, identical title + description, 3 channels.
 *
 * The predicate is deliberately strict so distinct works never merge:
 *  - same kind, durations within max(6s, 15%) (same tolerance as the
 *    multilingual grouping),
 *  - normalized titles identical,
 *  - normalized descriptions identical and at least 10 chars (an empty
 *    or boilerplate-short description proves nothing),
 *  - channel handles share the same base after stripping trailing
 *    digits (base at least 4 chars), and the handles are not identical
 *    (same-channel repeats are the multilingual grouping's job).
 *
 * Returns groups in the same shape as groupLanguageVersions so the
 * existing card UI folds the duplicates into one representative card
 * with links to the folded copies. Nothing is hidden or deleted: every
 * copy stays reachable from the representative card and from its own
 * channel page.
 */
export type DuplicateGroupable = LanguageGroupable & { description?: string | null };

const normDescText = (s: string) => normTitleText(s ?? "");

export function handleBase(handle: string): string {
  return handle.replace(/\d+$/, "");
}

function isExactDuplicateAcrossHandles(a: DuplicateGroupable, b: DuplicateGroupable): boolean {
  if (a.kind !== b.kind) return false;
  const ha = a.channel?.handle ?? "";
  const hb = b.channel?.handle ?? "";
  if (!ha || !hb || ha === hb) return false;
  const base = handleBase(ha);
  if (base.length < 4 || base !== handleBase(hb)) return false;
  const maxDur = Math.max(a.duration, b.duration);
  if (Math.abs(a.duration - b.duration) > Math.max(6, maxDur * 0.15)) return false;
  if (!normTitleText(a.title) || normTitleText(a.title) !== normTitleText(b.title)) return false;
  const da = normDescText(a.description ?? "");
  if (da.length < 10 || da !== normDescText(b.description ?? "")) return false;
  return true;
}

export function groupExactDuplicates<T extends DuplicateGroupable>(items: T[]): LanguageGroup<T>[] {
  const parent = items.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (isExactDuplicateAcrossHandles(items[i], items[j])) parent[find(j)] = find(i);
    }
  }
  const byRoot = new Map<number, number[]>();
  items.forEach((_, i) => {
    const r = find(i);
    const arr = byRoot.get(r) ?? [];
    arr.push(i);
    byRoot.set(r, arr);
  });
  const groups: LanguageGroup<T>[] = [];
  for (const idxs of byRoot.values()) {
    const members = idxs.map((i) => items[i]);
    groups.push({ rep: members[0], versions: members });
  }
  groups.sort((g1, g2) => items.indexOf(g1.rep) - items.indexOf(g2.rep));
  return groups;
}

export function spreadByChannelAndSeries<
  T extends { title: string; channel?: { handle?: string } | null },
>(items: T[]): T[] {
  const keyOf = (v: T) => {
    const handle = v.channel?.handle ?? "";
    const s = seriesKey(v.title);
    return s ? `${handle}#${s}` : handle;
  };
  const rest = [...items];
  const out: T[] = [];
  let lastKey: string | null = null;
  while (rest.length > 0) {
    let idx = rest.findIndex((v) => keyOf(v) !== lastKey);
    if (idx < 0) idx = 0;
    const [next] = rest.splice(idx, 1);
    out.push(next);
    lastKey = keyOf(next);
  }
  return out;
}

/**
 * Self-introduction spreading (Genie feedback): channel/series spreading
 * does not stop self-introduction videos from *different* channels from
 * clustering — a run of near-identical "nice to meet you" uploads reads
 * as spam even when every card is from a different channel.
 *
 * Round 1 only avoided *adjacent* intros. Round 2 (cooldown) kept intros
 * at or below roughly one in four while non-intros lasted, but deferred
 * intros piled up wherever the non-intro material ran out — Genie's
 * re-check found three intros in a row at the tail of the feed.
 *
 * Round 3 drops the cooldown for even distribution over the whole list:
 * the intros are spread across the (non-intros + 1) gaps around the
 * non-intro videos as evenly as the counts allow. Every gap receives
 * floor(k / gaps) intros, the remainder goes one each to evenly spaced
 * gaps, so the gap sizes between intro runs differ by at most one and
 * the longest possible intro run is ceil(k / gaps) — the theoretical
 * minimum for the given material (a run can only remain when intros
 * outnumber the gaps, i.e. intros are the majority). No front-loading
 * and no tail-loading: the intro share of any window tracks the share
 * of the whole list. Pure reorder — nothing is hidden or dropped, and
 * the relative order inside each class (intros / non-intros) is kept.
 */
export function spreadIntros<T>(items: T[], isIntro: (v: T) => boolean): T[] {
  const intros: T[] = [];
  const others: T[] = [];
  for (const v of items) (isIntro(v) ? intros : others).push(v);
  const k = intros.length;
  const m = others.length;
  if (k === 0 || m === 0) return [...items];
  const gaps = m + 1;
  const base = Math.floor(k / gaps);
  const rem = k % gaps;
  // Which gaps get one extra intro: chosen evenly across all gaps.
  const fuller = new Set<number>();
  for (let j = 0; j < rem; j++) fuller.add(Math.floor(((j + 0.5) * gaps) / rem));
  const out: T[] = [];
  let ii = 0;
  for (let g = 0; g < gaps; g++) {
    const count = base + (fuller.has(g) ? 1 : 0);
    for (let t = 0; t < count; t++) out.push(intros[ii++]);
    if (g < m) out.push(others[g]);
  }
  return out;
}

/**
 * Per-channel cap with spacer backfill (Genie feedback, round 4).
 *
 * spreadIntros alone cannot keep its spacing once a per-channel cap is
 * applied afterwards: the cap cuts whichever videos happen to exceed it,
 * and when the cut videos are the non-intro "spacers" between intros,
 * the intros on both sides become adjacent (three intros in a row at
 * the rendered feed's tail) and the feed shrinks (34 -> 19 on the
 * production data of 2026-12-29).
 *
 * This applies the cap and, for every cut spacer, substitutes an older
 * non-intro video from `pool` (videos outside the recent window, passed
 * newest-first) at the exact position of the cut video, so the intro
 * layout produced by spreadIntros is preserved and the feed keeps its
 * length. Rules:
 *  - the cap counts backfilled videos too (a pool video is only used
 *    while its own channel is still under the cap);
 *  - intros are never substituted — a cut intro is simply dropped,
 *    exactly as the plain cap did;
 *  - a pool video is used at most once, never duplicates a video in
 *    `items`, and is skipped when its series already appears in the
 *    feed (the home feed shows one card per series);
 *  - when no eligible pool video remains, the spacer is left out
 *    (reported via `unfilled`) rather than breaking the cap.
 * Pure reorder + substitution: nothing is hidden that the plain cap
 * would have shown, and the relative order of the surviving `items`
 * (and of the pool picks) is kept. Because substitutions are always
 * non-intros at spacer positions, the intro positions — and therefore
 * the intro share of any prefix — are identical to the spread layout.
 */
export interface ChannelCapBackfillResult<T> {
  feed: T[];
  /** Non-intro videos cut by the cap. */
  droppedSpacers: number;
  /** Intro videos cut by the cap (never substituted). */
  droppedIntros: number;
  /** Cut spacers replaced from the pool. */
  backfilled: number;
  /** Cut spacers that stayed out because the pool ran dry. */
  unfilled: number;
  /** Pool videos actually inserted, in insertion order. */
  picks: T[];
}

export function applyChannelCapWithBackfill<
  T extends { id: number; title: string; channel?: { handle?: string } | null },
>(items: T[], cap: number, pool: T[], isIntro: (v: T) => boolean): ChannelCapBackfillResult<T> {
  const perChannel = new Map<string, number>();
  const countOf = (v: T) => perChannel.get(v.channel?.handle ?? "") ?? 0;
  const inFeed = new Set(items.map((v) => v.id));
  const usedPool = new Set<number>();
  const feedSeries = new Set<string>();
  for (const v of items) {
    const s = seriesKey(v.title);
    if (s) feedSeries.add(s);
  }
  const feed: T[] = [];
  const picks: T[] = [];
  let droppedSpacers = 0;
  let droppedIntros = 0;
  let backfilled = 0;
  for (const v of items) {
    if (countOf(v) < cap) {
      perChannel.set(v.channel?.handle ?? "", countOf(v) + 1);
      feed.push(v);
      continue;
    }
    if (isIntro(v)) {
      droppedIntros++;
      continue;
    }
    droppedSpacers++;
    const cand = pool.find((p) => {
      if (usedPool.has(p.id) || inFeed.has(p.id)) return false;
      if (countOf(p) >= cap) return false;
      const s = seriesKey(p.title);
      if (s && feedSeries.has(s)) return false;
      return true;
    });
    if (!cand) continue;
    usedPool.add(cand.id);
    perChannel.set(cand.channel?.handle ?? "", countOf(cand) + 1);
    const s = seriesKey(cand.title);
    if (s) feedSeries.add(s);
    feed.push(cand);
    picks.push(cand);
    backfilled++;
  }
  return { feed, droppedSpacers, droppedIntros, backfilled, unfilled: droppedSpacers - backfilled, picks };
}

/**
 * Windowed diversification (feedback round 2): spreading only avoided
 * immediate repeats, so one channel could still take ~1/3 of the first
 * screen (e.g. 5 of the first 17). Greedy pick: prefer a video whose
 * channel appears at most once in the previous 7 picks; fall back to a
 * different channel from the previous pick, then to anything left.
 * Each channel's own order is preserved.
 */
export function diversifyFeed<T extends { channel?: { handle?: string } | null }>(items: T[]): T[] {
  const rest=[...items]; const out:T[]=[];
  const handle=(v:T)=>v.channel?.handle??"";
  while(rest.length){
    const window=out.slice(-7);
    let idx=rest.findIndex(v=>window.filter(x=>handle(x)===handle(v)).length<2 && handle(v)!==(out.length?handle(out[out.length-1]):null));
    if(idx<0) idx=rest.findIndex(v=>window.filter(x=>handle(x)===handle(v)).length<2);
    if(idx<0) idx=rest.findIndex(v=>handle(v)!==(out.length?handle(out[out.length-1]):null));
    if(idx<0) idx=0;
    out.push(rest.splice(idx,1)[0]);
  }
  return out;
}
