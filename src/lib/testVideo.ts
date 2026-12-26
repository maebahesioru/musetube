/**
 * Verification / test uploads. They stay in the catalogue (channel pages,
 * search, direct links) but the home page groups them into their own
 * "検証用" shelf so the main feed reads as real content, and cards carry a
 * 検証用 badge so they are recognisable everywhere.
 */
export function isTestVideo(v: { title: string; channel: { handle: string } | null }): boolean {
  const handle = v.channel?.handle ?? "";
  if (/(test|verify|debug|prod_)/i.test(handle)) return true;
  return /(検証|テスト投稿|動作確認|【テスト】|（テスト）)/.test(v.title);
}
