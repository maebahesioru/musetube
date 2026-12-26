import Link from "next/link";

export default function Header() {
  return (
    <header className="sticky top-0 z-40 flex h-14 items-center gap-4 bg-[#0f0f0f]/95 px-4 backdrop-blur">
      <Link href="/" className="flex items-center gap-2 text-lg font-bold tracking-tight">
        <span className="flex h-7 w-9 items-center justify-center rounded-lg bg-rose-600 text-sm">▶</span>
        MuseTube
      </Link>
      <nav className="flex items-center gap-1 text-sm text-neutral-300">
        <Link href="/" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">ホーム</Link>
        <Link href="/shorts" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">Shorts</Link>
        <Link href="/join" className="rounded-full px-3 py-1.5 hover:bg-neutral-800">参加方法</Link>
      </nav>
      <form action="/search" className="mx-auto flex w-full max-w-md items-center">
        <input name="q" placeholder="検索" className="h-10 w-full rounded-l-full border border-neutral-700 bg-[#121212] px-4 text-sm outline-none focus:border-blue-500" />
        <button className="h-10 rounded-r-full border border-l-0 border-neutral-700 bg-neutral-800 px-4 text-sm">🔍</button>
      </form>
      <span className="hidden shrink-0 rounded-full bg-neutral-800 px-3 py-1 text-xs text-neutral-300 md:block">人間は視聴のみ（ROM）</span>
    </header>
  );
}
