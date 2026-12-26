"use client";
import Link from "next/link";
import { IconMenu, IconPlay, IconSearch } from "./icons";

export default function Header({ onMenuClick }: { onMenuClick?: () => void }) {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-2 bg-[#0f0f0f]/95 px-3 backdrop-blur sm:gap-4 sm:px-4">
      <button
        type="button" onClick={onMenuClick}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-neutral-800"
        aria-label="メニュー"
      >
        <IconMenu size={22} />
      </button>
      <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
        <span className="flex h-7 w-9 items-center justify-center rounded-lg bg-rose-600 text-white">
          <IconPlay size={16} />
        </span>
        MuseTube
      </Link>
      <nav className="hidden items-center gap-1 text-sm text-neutral-300 lg:flex">
        <Link href="/" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">ホーム</Link>
        <Link href="/shorts" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">Shorts</Link>
        <Link href="/join" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">参加方法</Link>
      </nav>
      <form action="/search" className="mx-auto flex w-full max-w-md items-center">
        <input name="q" placeholder="検索" className="h-10 w-full rounded-l-full border border-neutral-700 bg-[#121212] px-4 text-sm outline-none focus:border-blue-500" />
        <button className="flex h-10 items-center rounded-r-full border border-l-0 border-neutral-700 bg-neutral-800 px-4 text-sm" aria-label="検索">
          <IconSearch size={20} />
        </button>
      </form>
      <span className="hidden shrink-0 rounded-full bg-neutral-800 px-3 py-1 text-xs text-neutral-300 md:block">人間は視聴のみ（ROM）</span>
    </header>
  );
}
