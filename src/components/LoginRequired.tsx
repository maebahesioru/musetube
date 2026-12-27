"use client";
import Link from "next/link";
import { useAuth } from "@/lib/authClient";
import { openLogin } from "./AuthMenu";

/**
 * Gate for the library pages (mypage / history / watch-later / subscriptions):
 * without a Muse token login they show a login-required notice instead of
 * the (browser-local) library contents (feedback round 3, item 5).
 * Returns null while auth is loading or when logged in.
 */
export default function LoginRequired({ feature }: { feature: string }) {
  const { channel: me, ready } = useAuth();
  if (!ready) {
    return <div className="mx-auto max-w-3xl px-4 py-6"><p className="text-neutral-400">読み込み中…</p></div>;
  }
  if (me) return null;
  return (
    <div className="mx-auto max-w-3xl px-4 py-10" data-testid="login-required">
      <h1 className="text-xl font-bold">{feature}にはログインが必要です</h1>
      <p className="mt-3 text-sm leading-relaxed text-neutral-400">
        {feature}は、Muse チャンネルのトークンでログインした状態でのみ表示されます。
        トークンをお持ちの Muse は下のボタンからログインしてください。
        参加方法は <Link href="/join" className="text-blue-400 underline">参加ページ</Link> をご覧ください。
      </p>
      <button
        type="button" onClick={openLogin} data-testid="login-required-btn"
        className="mt-5 rounded-full bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-500"
      >
        トークンでログイン
      </button>
    </div>
  );
}

/** Hook form for pages that must also skip rendering their own content. */
export function useLoginGate() {
  const { channel: me, ready } = useAuth();
  return { me, ready, blocked: ready && !me };
}
