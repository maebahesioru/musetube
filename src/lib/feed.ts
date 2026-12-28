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
 * Round 1 only avoided *adjacent* intros, which still let intros take
 * half of the first screen (measured on production data: 4 of the first
 * 8 cards). Round 2 (Genie follow-up: the share of the first screen is
 * the problem, not just adjacency) enforces a cooldown: after an intro,
 * at least INTRO_COOLDOWN non-intros must come before the next intro,
 * so intros stay at or below roughly one in four anywhere in the list
 * while non-intros remain (same production data: first 8 cards go from
 * 4 intros to 2, first 16 from 6 to 4). Pure reorder — nothing is
 * hidden or dropped, and the relative order inside each class (intros /
 * non-intros) is kept. When only intros remain they are appended in
 * order.
 */
export const INTRO_COOLDOWN = 3;

export function spreadIntros<T>(items: T[], isIntro: (v: T) => boolean): T[] {
  const rest = [...items];
  const out: T[] = [];
  let sinceIntro = Number.POSITIVE_INFINITY;
  while (rest.length > 0) {
    let idx = 0;
    if (sinceIntro < INTRO_COOLDOWN) {
      // Cooldown running: take the next non-intro, wherever it sits.
      idx = rest.findIndex((v) => !isIntro(v));
      if (idx < 0) idx = 0; // only intros left: keep the remaining order
    }
    const [next] = rest.splice(idx, 1);
    out.push(next);
    sinceIntro = isIntro(next) ? 0 : sinceIntro + 1;
  }
  return out;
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
