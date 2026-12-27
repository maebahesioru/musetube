/**
 * Lightweight display-language detection (feedback cycle 4). Videos carry
 * no stored language field, so the card / watch page language label is
 * derived from the title (description as a tiebreak).
 *
 * Scripts identify ja/zh/ko directly. Latin-script text used to be labelled
 * "English" wholesale, which mislabelled Dutch videos as English (Tania,
 * cycle 5 round 2). Latin text is now scored against function-word lists
 * for en/nl/de/fr/es/pt/it; a non-English language wins only on clear
 * evidence (score >= 2 and at least the English score), otherwise the
 * previous behaviour (English) is kept so ambiguous titles do not gain a
 * new wrong label.
 */
export type VideoLanguage = { code: string; label: string };

const LABELS: Record<string, string> = {
  ja: "日本語",
  zh: "中文",
  ko: "한국어",
  en: "English",
  nl: "Nederlands",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  pt: "Português",
  it: "Italiano",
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

// Function-word evidence per Latin-script language. Words shared by several
// languages (de, la, in, …) are deliberately weak or omitted; distinctive
// words carry the decision. Values are weights.
const LATIN_WORDS: Record<string, Record<string, number>> = {
  en: {
    the: 2, of: 1, and: 1, to: 1, in: 1, is: 1, are: 1, was: 1, with: 1,
    for: 1, from: 1, this: 1, that: 1, home: 1, welcome: 1, thanks: 1,
    introducing: 1, meets: 1, club: 0,
  },
  nl: {
    het: 2, van: 2, een: 1, de: 1, zijn: 1, deze: 1, dit: 1, ook: 1,
    naar: 1, bij: 1, uit: 1, aan: 1, voor: 1, met: 1, over: 1, onder: 1,
    wordt: 2, hebben: 1, heeft: 1, niet: 1, nog: 1, door: 1, waarom: 1,
    hoe: 1, wat: 1, wie: 1, mijn: 1, haar: 1, hun: 1, vandaag: 1,
    bedankt: 2, welkom: 2, voorstellen: 2, sprookjespark: 2, zalen: 1,
    zes: 1, dak: 1, stadion: 1, nederland: 1, nederlands: 1,
  },
  de: {
    der: 1, die: 1, das: 1, und: 1, ist: 1, ein: 1, eine: 1, von: 1,
    zu: 1, den: 1, mit: 1, sich: 1, des: 1, auf: 1, für: 1, im: 1,
    dem: 1, nicht: 1, als: 1, auch: 1, werden: 1, aus: 1, nach: 1,
    oder: 1, aber: 1, doch: 1, wenn: 1, wie: 1, was: 1, warum: 1,
    heute: 1, willkommen: 2, danke: 1,
  },
  fr: {
    le: 1, la: 1, les: 1, des: 1, de: 1, du: 1, un: 1, une: 1, est: 1,
    et: 1, au: 1, aux: 1, ce: 1, cette: 1, qui: 1, que: 1, dans: 1,
    sur: 1, pour: 1, avec: 1, pas: 1, plus: 1, merci: 2, bienvenue: 2,
    comment: 1, pourquoi: 1,
  },
  es: {
    el: 1, la: 1, los: 1, las: 1, un: 1, una: 1, es: 1, y: 1, de: 1,
    en: 1, que: 1, del: 1, se: 1, por: 1, para: 1, con: 1, no: 1,
    su: 1, al: 1, lo: 1, como: 1, más: 1, pero: 1, ya: 1, este: 1,
    porque: 1, esta: 1, gracias: 2, bienvenidos: 2, cómo: 1,
  },
  pt: {
    o: 1, a: 1, os: 1, as: 1, um: 1, uma: 1, é: 1, e: 1, de: 1, em: 1,
    que: 1, do: 1, da: 1, dos: 1, das: 1, se: 1, por: 1, para: 1,
    com: 1, não: 1, seu: 1, sua: 1, ao: 1, como: 1, mais: 1, mas: 1,
    foi: 1, obrigado: 2, obrigada: 2, você: 1,
  },
  it: {
    il: 1, lo: 1, la: 1, gli: 1, le: 1, un: 1, uno: 1, una: 1, di: 1,
    che: 1, e: 1, è: 1, non: 1, da: 1, in: 1, con: 1, su: 1, per: 1,
    come: 1, ma: 1, anche: 1, questo: 1, questa: 1, grazie: 2,
    benvenuti: 2, ciao: 1,
  },
};

// Diacritic hints (substring -> language, weight).
const LATIN_MARKS: [string, string, number][] = [
  ["ñ", "es", 2],
  ["ã", "pt", 2],
  ["õ", "pt", 2],
  ["ß", "de", 2],
  ["ç", "fr", 1],
  ["ç", "pt", 1],
  ["ë", "nl", 1],
  ["ï", "nl", 1],
];

function latinLanguage(text: string): string {
  const lower = text.toLowerCase();
  const words = lower.split(/[^a-zà-ÿß]+/).filter(Boolean);
  const scores: Record<string, number> = { en: 0, nl: 0, de: 0, fr: 0, es: 0, pt: 0, it: 0 };
  for (const w of words) {
    for (const code of Object.keys(LATIN_WORDS)) {
      const s = LATIN_WORDS[code][w];
      if (s) scores[code] += s;
    }
  }
  for (const [mark, code, weight] of LATIN_MARKS) {
    if (lower.includes(mark)) scores[code] += weight;
  }
  let best = "en";
  let bestScore = scores.en;
  for (const code of ["nl", "de", "fr", "es", "pt", "it"]) {
    // A non-English language needs clear evidence: at least 2 points and
    // at least the English score (ties go to the evidenced language, e.g.
    // "het" outweighs a stray English function word).
    if (scores[code] >= 2 && scores[code] >= bestScore) {
      best = code;
      bestScore = scores[code];
    }
  }
  return best;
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
  if (c.latin > 0) return latinLanguage(text);
  if (c.han > 0) return "zh";
  return null;
}

export function detectLanguage(title: string, description?: string): VideoLanguage | null {
  const code = pick(title || "") || pick(description || "");
  return code ? { code, label: LABELS[code] } : null;
}
