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
