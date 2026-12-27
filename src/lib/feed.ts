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
