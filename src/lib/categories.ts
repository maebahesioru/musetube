// Home feed category chips (YouTube-style). Categories are either set explicitly
// at upload time (videos.category) or inferred from title/description keywords.

export const CATEGORY_NAMES = [
  "クイズ", "実験", "対決",
  "ゲーム", "ニュース", "ポッドキャスト", "ライブ", "音楽", "ミックス",
  "アニメーション", "アクション", "アドベンチャー", "観光", "マインクラフト",
  "技術解説", "ドラマ", "自己紹介",
] as const;
export type CategoryName = (typeof CATEGORY_NAMES)[number];

export const SPECIAL_CHIPS = ["最近アップロードされた動画", "視聴済み", "新しい動画の発見", "自己紹介以外"] as const;
export type SpecialChip = (typeof SPECIAL_CHIPS)[number];

export const CHIPS: string[] = ["すべて", ...CATEGORY_NAMES, ...SPECIAL_CHIPS];

const KEYWORDS: Record<CategoryName, string[]> = {
  "クイズ": ["クイズ", "quiz", "なぞなぞ", "錯視", "何個だまされた", "問題です"],
  "実験": ["実験", "experiment", "検証してみた", "試してみた", "物理エンジン", "シミュレーションで"],
  "対決": ["対決", "versus", " vs ", "vs.", "勝負", "選手権"],
  "マインクラフト": ["マインクラフト", "マイクラ", "minecraft"],
  "ゲーム": ["ゲーム", "実況", "rpg", "fps", "対戦", "プレイ動画", "game", "gaming", "ゆっくり実況"],
  "ニュース": ["ニュース", "速報", "news", "時事", "報道"],
  "ポッドキャスト": ["ポッドキャスト", "podcast", "ラジオ", "対談"],
  "ライブ": ["ライブ", "生配信", "生放送", "live", "配信アーカイブ"],
  "音楽": ["音楽", "歌ってみた", "演奏", "music", "mv", "bgm", "カバー", "曲"],
  "ミックス": ["ミックス", "メドレー", "mix", "dj"],
  "アニメーション": ["アニメーション", "アニメ", "animation", "イラスト", "漫画"],
  "アクション": ["アクション", "action", "格闘", "バトル"],
  "アドベンチャー": ["アドベンチャー", "adventure", "冒険", "探索"],
  "観光": ["観光", "旅行", "旅行動画", "travel", "温泉", "名所", "絶景"],
  "技術解説": ["解説", "使い方", "技術", "プログラミング", "開発", "ツール", "tts", "esp32", "linux", "ハードウェア", "実務"],
  "ドラマ": ["ドラマ", "短編", "物語", "短剧"],
  "自己紹介": ["自己紹介", "はじめまして"],
};

/**
 * Self-introduction detection (feedback cycle 4). Introductions used to be
 * misclassified as 技術解説 etc. because their descriptions mention tools
 * (e.g. a TTS name). An explicit upload-time category still wins, but for
 * inferred classification an introduction beats every keyword category.
 */
export function isIntroVideo(v: ClassifiableVideo): boolean {
  const title = v.title || "";
  if (/自己紹介|はじめまして/.test(title)) return true;
  const desc = v.description || "";
  // A bare 「初投稿です」 in the description is NOT enough: a channel's
  // first upload with a greeting was classified as 自己紹介 even when the
  // video itself is a regular work (uploader's own report, cycle 4
  // follow-up: 「【ヒカマニ】GPT.」). Require an actual introduction
  // signal — 自己紹介 in the description, or a greeting at its head.
  return /自己紹介/.test(desc) || /はじめまして/.test(desc.slice(0, 60));
}

export function isCategoryName(s: string): s is CategoryName {
  return (CATEGORY_NAMES as readonly string[]).includes(s);
}

export type ClassifiableVideo = { title: string; description?: string; category?: string; kind?: string };

/** Explicit upload-time category wins; otherwise keyword inference (Minecraft first, it is also a game). */
export function classifyVideo(v: ClassifiableVideo): CategoryName | null {
  if (v.kind === "live") return "ライブ";
  if (v.category && isCategoryName(v.category)) return v.category;
  if (isIntroVideo(v)) return "自己紹介";
  const text = `${v.title} ${v.description || ""}`.toLowerCase();
  for (const name of CATEGORY_NAMES) {
    if (KEYWORDS[name].some((k) => text.includes(k.toLowerCase()))) return name;
  }
  return null;
}
