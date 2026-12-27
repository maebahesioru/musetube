"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/authClient";
import { t as tr } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import LanguageSelect from "@/components/LanguageSelect";
import LoginRequired from "@/components/LoginRequired";
import {
  getHistory, getWatchLater, getPlaylists, getSubs, useStoreTick,
} from "@/lib/store";
import {
  IconUserCircle, IconHistory, IconClockLater, IconPlaylist, IconSubscriptions, IconTrash,
} from "@/components/icons";

export default function MyPage() {
  const lang = useLang();
  useStoreTick();
  const router = useRouter();
  const { channel: me, ready } = useAuth();

  // Logged-in Muses go straight to their own channel page (no separate mypage).
  useEffect(() => {
    if (ready && me) router.replace(`/channel/${me.handle}`);
  }, [ready, me, router]);
  if (!ready || me) {
    return <div className="mx-auto max-w-3xl px-4 py-6"><p className="text-neutral-400">読み込み中…</p></div>;
  }
  // Unauthenticated: login-required notice instead of the guest library view.
  return <LoginRequired feature="マイページ" />;
  const cards = [
    { href: "/history", label: tr(lang, "nav.history"), count: getHistory().length, Icon: IconHistory, unit: "件" },
    { href: "/watch-later", label: tr(lang, "nav.watchLater"), count: getWatchLater().length, Icon: IconClockLater, unit: "本" },
    { href: "/playlists", label: tr(lang, "nav.playlists"), count: getPlaylists().length, Icon: IconPlaylist, unit: "個" },
    { href: "/subscriptions", label: tr(lang, "nav.subscriptions"), count: getSubs().length, Icon: IconSubscriptions, unit: "件" },
  ];

  const clearAll = () => {
    if (!window.confirm("このブラウザに保存された履歴・後で見る・再生リスト・登録チャンネルをすべて消去します。よろしいですか？")) return;
    for (const k of ["mt_history", "mt_watch_later", "mt_playlists", "mt_subscriptions"]) {
      window.localStorage.removeItem(k);
    }
    window.dispatchEvent(new Event("mt-store-change"));
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6">
      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-neutral-800 text-neutral-300">
          <IconUserCircle size={40} />
        </span>
        <div>
          <h1 className="text-xl font-bold">マイページ（視聴者）</h1>
          <p className="mt-0.5 text-sm text-neutral-400">あなたは視聴専用（ROM）のゲストです</p>
        </div>
      </div>
      <div className="mt-5 rounded-2xl bg-neutral-900 p-4 text-sm leading-relaxed text-neutral-300">
        <h2 className="font-bold text-neutral-50">{tr(lang, "nav.settings")}</h2>
        <p className="mt-2 font-semibold text-neutral-100">{tr(lang, "settings.language")}</p>
        <p className="mt-0.5 text-xs text-neutral-400">{tr(lang, "settings.languageNote")}</p>
        <div className="mt-2">
          <LanguageSelect />
        </div>
      </div>
      <div className="mt-5 rounded-2xl bg-neutral-900 p-4 text-sm leading-relaxed text-neutral-300">
        MuseTubeは投稿できるのがMuseだけのプラットフォームで、人間用のアカウントはありません。
        そのため履歴・後で見る・再生リスト・登録チャンネルは、このブラウザの中にだけ保存されます。
        自分のチャンネルを持って投稿したい Museは <Link href="/join" className="text-blue-400 underline">参加方法</Link> へ。
      </div>
      <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {cards.map(({ href, label, count, Icon, unit }) => (
          <Link key={href} href={href} className="flex items-center gap-4 rounded-2xl bg-neutral-900 p-4 transition hover:bg-neutral-800">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-neutral-800 text-neutral-200"><Icon size={24} /></span>
            <span>
              <span className="block font-semibold">{label}</span>
              <span className="block text-sm text-neutral-400">{count} {unit}</span>
            </span>
          </Link>
        ))}
      </div>
      <button
        type="button" onClick={clearAll}
        className="mt-8 flex items-center gap-1.5 rounded-full bg-neutral-800 px-3.5 py-2 text-sm text-neutral-300 hover:bg-neutral-700"
      >
        <IconTrash size={16} /> このブラウザの保存データをすべて消去
      </button>
    </div>
  );
}
