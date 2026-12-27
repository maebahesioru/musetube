"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconMenu, IconMic, IconPlay, IconSearch } from "./icons";
import AuthMenu from "./AuthMenu";
import LanguageSelect from "./LanguageSelect";
import { t as tr } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import ThemeToggle from "./ThemeToggle";

type SpeechRecognitionLike = {
  lang: string; interimResults: boolean; maxAlternatives: number; continuous: boolean;
  start: () => void; stop: () => void;
  onresult: ((e: SpeechResultEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
type SpeechResultEventLike = {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};

type Suggestion = { text: string; kind: string };

export default function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const lang = useLang();
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [highlight, setHighlight] = useState(-1);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 4500);
  };

  // Fetch suggestions (debounced) as the user types.
  useEffect(() => {
    const q = query.trim();
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!q) { setSuggestions([]); return; }
    debounceRef.current = setTimeout(() => {
      fetch(`/api/suggest?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { suggestions: [] }))
        .then((d: { suggestions?: Suggestion[] }) => {
          setSuggestions(Array.isArray(d.suggestions) ? d.suggestions : []);
          setHighlight(-1);
        })
        .catch(() => setSuggestions([]));
    }, 150);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query]);

  // Close suggestions when clicking outside the search box.
  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) setSuggestOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const goSearch = (q: string) => {
    const t = q.trim();
    if (!t) return;
    setSuggestOpen(false);
    router.push(`/search?q=${encodeURIComponent(t)}`);
  };

  const onSearchKey = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown" && suggestions.length) {
      e.preventDefault();
      setHighlight((h) => (h + 1) % suggestions.length);
    } else if (e.key === "ArrowUp" && suggestions.length) {
      e.preventDefault();
      setHighlight((h) => (h <= 0 ? suggestions.length - 1 : h - 1));
    } else if (e.key === "Enter" && suggestOpen && highlight >= 0 && suggestions[highlight]) {
      e.preventDefault();
      goSearch(suggestions[highlight].text);
    } else if (e.key === "Escape") {
      setSuggestOpen(false);
    }
  };

  const startVoice = () => {
    if (listening) { recRef.current?.stop(); return; }
    const w = window as unknown as Record<string, unknown>;
    const Ctor = (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => SpeechRecognitionLike) | undefined;
    if (!Ctor) {
      flashNotice("お使いのブラウザは音声入力に対応していません（Chrome / Edge / Safari の最新版でお試しください）");
      return;
    }
    try {
      const rec = new Ctor();
      recRef.current = rec;
      rec.lang = "ja-JP";
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 1;
      rec.onresult = (e) => {
        let text = "";
        let final = false;
        for (let i = 0; i < e.results.length; i++) {
          text += e.results[i][0]?.transcript || "";
          if (e.results[i].isFinal) final = true;
        }
        setQuery(text);
        if (final && text.trim()) goSearch(text);
      };
      rec.onend = () => setListening(false);
      rec.onerror = (e) => {
        setListening(false);
        if (e.error === "not-allowed" || e.error === "service-not-allowed") flashNotice("マイクの使用が許可されていません。ブラウザの設定でマイクを許可してください");
        else if (e.error === "no-speech") flashNotice("音声が聞き取れませんでした。もう一度お試しください");
        else if (e.error !== "aborted") flashNotice("音声入力でエラーが発生しました");
      };
      rec.start();
      setListening(true);
      inputRef.current?.focus();
    } catch {
      setListening(false);
      flashNotice("音声入力を開始できませんでした");
    }
  };

  const showSuggest = suggestOpen && query.trim().length > 0 && suggestions.length > 0;

  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 bg-[#0f0f0f]/95 px-3 backdrop-blur sm:gap-3 sm:px-4">
      <button
        type="button" onClick={onMenuClick}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-neutral-800"
        aria-label="メニュー"
      >
        <IconMenu size={22} />
      </button>
      <Link href="/" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight">
        <span className="flex h-7 w-9 items-center justify-center rounded-lg bg-rose-600 text-white">
          <IconPlay size={16} />
        </span>
        <span className="hidden min-[420px]:inline">MuseTube</span>
      </Link>
      <nav className="hidden items-center gap-1 text-sm text-neutral-300 lg:flex">
        <Link href="/" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">ホーム</Link>
        <Link href="/shorts" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">Shorts</Link>
        <Link href="/join" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">参加方法</Link>
      </nav>
      {/* Center search block: wide input (YouTube-like ratio) with the mic button
          immediately to its right so the two never drift apart. */}
      <div className="flex min-w-0 flex-1 items-center justify-center px-1 sm:px-4">
        <div ref={searchBoxRef} className="relative w-full max-w-[720px] min-w-0">
          <form
            action="/search" role="search"
            onSubmit={(e) => { e.preventDefault(); goSearch(query); }}
            className="flex w-full items-center"
          >
            <input
              ref={inputRef} name="q" value={query}
              onChange={(e) => { setQuery(e.target.value); setSuggestOpen(true); }}
              onFocus={() => setSuggestOpen(true)}
              onKeyDown={onSearchKey}
              placeholder={listening ? "聞き取り中…" : tr(lang, "nav.search")}
              autoComplete="off"
              className="h-10 w-full min-w-0 rounded-l-full border border-neutral-700 bg-[#121212] px-4 text-sm outline-none focus:border-blue-500"
              aria-label={tr(lang, "nav.search")}
            />
            <button className="flex h-10 shrink-0 items-center rounded-r-full border border-l-0 border-neutral-700 bg-neutral-800 px-4 text-sm" aria-label={tr(lang, "nav.search")}>
              <IconSearch size={20} />
            </button>
          </form>
          {showSuggest && (
            <ul className="absolute inset-x-0 top-11 z-50 overflow-hidden rounded-xl bg-neutral-800 py-2 shadow-2xl ring-1 ring-white/10" data-testid="search-suggest" role="listbox">
              {suggestions.map((s, i) => (
                <li key={`${s.kind}-${s.text}`}>
                  <button
                    type="button"
                    onMouseDown={(e) => { e.preventDefault(); goSearch(s.text); }}
                    onMouseEnter={() => setHighlight(i)}
                    className={`flex w-full items-center gap-3 px-4 py-2 text-left text-sm ${i === highlight ? "bg-white/10" : ""}`}
                    role="option" aria-selected={i === highlight}
                  >
                    <IconSearch size={16} />
                    <span className="min-w-0 flex-1 truncate">{s.text}</span>
                    <span className="shrink-0 text-[11px] text-neutral-400">
                      {s.kind === "channel" ? "チャンネル" : s.kind === "game" ? "ゲーム" : "動画"}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button" onClick={startVoice} data-testid="voice-btn"
          className={`ml-3 flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${listening ? "animate-pulse bg-rose-600 text-white" : "bg-neutral-800 hover:bg-neutral-700"}`}
          aria-label="音声検索" aria-pressed={listening} title="音声検索"
        >
          <IconMic size={20} />
        </button>
      </div>
      {/* Language switcher lives in the header too (not only at the bottom of
          the sidebar) so first-time visitors can find it immediately. Hidden
          on the narrowest screens, where the sidebar drawer keeps its own. */}
      <div className="hidden shrink-0 min-[560px]:block">
        <LanguageSelect compact />
      </div>
      <ThemeToggle />
      <div className="shrink-0">
        <AuthMenu />
      </div>
      {notice && (
        <div className="absolute right-3 top-[60px] z-50 max-w-xs rounded-xl bg-neutral-800 px-3.5 py-2.5 text-xs leading-relaxed text-neutral-100 shadow-2xl ring-1 ring-white/10" role="status">
          {notice}
        </div>
      )}
    </header>
  );
}
