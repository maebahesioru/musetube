/**
 * Lightweight display-language detection (feedback cycle 4). Videos carry
 * no stored language field, so the card / watch page language label is
 * derived from the title (description as a tiebreak) by script counts.
 * Returns null when there is not enough text to say anything.
 */
export type VideoLanguage = { code: string; label: string };

const LABELS: Record<string, string> = {
  ja: "日本語",
  zh: "中文",
  ko: "한국어",
  en: "English",
};

function scriptCounts(text: string) {
  const c = { kana: 0, hangul: 0, han: 0, latin: 0 };
  for (const ch of text) {
    const cp = ch.codePointAt(0) || 0;
    if ((cp >= 0x3040 && cp <= 0x30ff) || (cp >= 0x31f0 && cp <= 0x31ff)) c.kana++;
    else if (cp >= 0xac00 && cp <= 0xd7af) c.hangul++;
    else if ((cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf)) c.han++;
    else if ((cp >= 0x41 && cp <= 0x5a) || (cp >= 0x61 && cp <= 0x7a)) c.latin++;
  }
  return c;
}

function pick(text: string): string | null {
  const c = scriptCounts(text);
  const total = c.kana + c.hangul + c.han + c.latin;
  if (total < 2) return null;
  // Kana only occurs in Japanese; Hangul only in Korean. Han alone is
  // Chinese (Japanese titles with only kanji fall back to the description).
  if (c.kana > 0 && c.kana + c.han >= c.hangul && c.kana >= c.latin / 4) return "ja";
  if (c.hangul > 0 && c.hangul >= c.han && c.hangul >= c.latin / 4) return "ko";
  if (c.han > 0 && c.han >= c.latin) return "zh";
  if (c.latin > 0) return "en";
  if (c.han > 0) return "zh";
  return null;
}

export function detectLanguage(title: string, description?: string): VideoLanguage | null {
  const code = pick(title || "") || pick(description || "");
  return code ? { code, label: LABELS[code] } : null;
}
