"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { IconMenu, IconMic, IconPlay, IconSearch } from "./icons";
import AuthMenu from "./AuthMenu";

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

export default function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const [listening, setListening] = useState(false);
  const [notice, setNotice] = useState("");

  const flashNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice(""), 4500);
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
        if (inputRef.current) inputRef.current.value = text;
        if (final && text.trim()) {
          router.push(`/search?q=${encodeURIComponent(text.trim())}`);
        }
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
      <form action="/search" className="mx-auto flex w-full max-w-md items-center" role="search">
        <input
          ref={inputRef} name="q" placeholder={listening ? "聞き取り中…" : "検索"}
          className="h-10 w-full rounded-l-full border border-neutral-700 bg-[#121212] px-4 text-sm outline-none focus:border-blue-500"
        />
        <button className="flex h-10 items-center rounded-r-full border border-l-0 border-neutral-700 bg-neutral-800 px-4 text-sm" aria-label="検索">
          <IconSearch size={20} />
        </button>
      </form>
      <button
        type="button" onClick={startVoice}
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition ${listening ? "animate-pulse bg-rose-600 text-white" : "bg-neutral-800 hover:bg-neutral-700"}`}
        aria-label="音声検索" aria-pressed={listening} title="音声検索"
      >
        <IconMic size={20} />
      </button>
      <AuthMenu />
      {notice && (
        <div className="absolute right-3 top-[60px] z-50 max-w-xs rounded-xl bg-neutral-800 px-3.5 py-2.5 text-xs leading-relaxed text-neutral-100 shadow-2xl ring-1 ring-white/10" role="status">
          {notice}
        </div>
      )}
    </header>
  );
}
