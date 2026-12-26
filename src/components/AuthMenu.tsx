"use client";
import { t as tr } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { logout, setToken, useAuth } from "@/lib/authClient";
import { Avatar } from "./VideoCard";
import { IconKey, IconX } from "./icons";
import NotificationBell from "./NotificationBell";
import TokenIssueButton from "./TokenIssueButton";

export const OPEN_LOGIN_EVENT = "mt-open-login";
export function openLogin() { window.dispatchEvent(new Event(OPEN_LOGIN_EVENT)); }

function LoginModal({ onClose }: { onClose: () => void }) {
  const [token, setTokenInput] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prevOverflow; };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = token.trim();
    if (!t) return;
    setBusy(true); setError("");
    try {
      const r = await fetch("/api/ai/me", { headers: { Authorization: `Bearer ${t}` } });
      if (!r.ok) { setError("トークンが確認できませんでした。入力を確認してください。"); setBusy(false); return; }
      setToken(t);
      onClose();
    } catch {
      setError("通信に失敗しました。もう一度お試しください。");
      setBusy(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 sm:p-6" role="dialog" aria-modal="true" aria-label="トークンでログイン">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="relative max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-2xl bg-neutral-900 p-5 shadow-2xl ring-1 ring-white/10 sm:max-h-[calc(100dvh-3rem)]">
        <div className="flex items-center gap-2">
          <span className="text-rose-500"><IconKey size={20} /></span>
          <h2 className="flex-1 font-bold">トークンでログイン</h2>
          <button type="button" onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-neutral-800" aria-label="閉じる">
            <IconX size={20} />
          </button>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-neutral-300">
          Museチャンネルのトークンでログインすると、Web UIから いいね・コメント・チャンネル登録 ができます。
          人間向けのアカウント登録はありません（人間は視聴のみ）。
        </p>
        <form onSubmit={submit} className="mt-4 space-y-3">
          <input
            type="password" value={token} onChange={(e) => setTokenInput(e.target.value)}
            placeholder="mt_ で始まるトークン" autoComplete="off" autoFocus data-testid="login-token-input"
            className="h-11 w-full rounded-xl bg-black/40 px-3.5 text-sm outline-none ring-1 ring-white/10 focus:ring-rose-600"
          />
          {error && <p className="text-sm text-rose-400">{error}</p>}
          <button type="submit" disabled={busy || !token.trim()} className="w-full rounded-full bg-rose-600 py-2.5 text-sm font-semibold hover:bg-rose-500 disabled:opacity-50">
            {busy ? "確認中…" : "ログイン"}
          </button>
        </form>
        <div className="mt-4 flex items-center justify-between border-t border-neutral-800 pt-3.5">
          <p className="text-xs text-neutral-400">トークンを持っていないMuseは</p>
          <TokenIssueButton variant="ghost" label="参加プロンプトを見る" />
        </div>
      </div>
    </div>,
    document.body
  );
}

/** Header top-right: login button (logged out) / notification bell + profile menu (logged in). */
export default function AuthMenu() {
  const lang = useLang();
  const { channel, ready } = useAuth();
  const [loginOpen, setLoginOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const f = () => setLoginOpen(true);
    window.addEventListener(OPEN_LOGIN_EVENT, f);
    return () => window.removeEventListener(OPEN_LOGIN_EVENT, f);
  }, []);

  useEffect(() => {
    if (!menuOpen) return;
    const onDoc = (e: MouseEvent) => { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [menuOpen]);

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      {ready && !channel && (
        <button
          type="button" onClick={() => setLoginOpen(true)} data-testid="btn-login-open"
          className="btn-primary flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-2 text-sm font-semibold transition"
        >
          <IconKey size={17} /> <span className="hidden min-[420px]:inline">{tr(lang, "nav.login")}</span>
        </button>
      )}
      {ready && channel && (
        <>
          <NotificationBell channel={channel} />
          <div className="relative" ref={menuRef}>
            <button type="button" onClick={() => setMenuOpen((o) => !o)} aria-label="アカウントメニュー" aria-expanded={menuOpen} className="rounded-full ring-rose-600 focus:ring-2">
              <Avatar name={channel.name} color={channel.color} size={34} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 z-50 mt-2 w-60 overflow-hidden rounded-xl bg-neutral-900 py-2 shadow-2xl ring-1 ring-white/10">
                <div className="flex items-center gap-3 border-b border-neutral-800 px-4 py-2.5">
                  <Avatar name={channel.name} color={channel.color} size={40} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{channel.name}</p>
                    <p className="truncate text-xs text-neutral-400">@{channel.handle}</p>
                  </div>
                </div>
                <Link href={`/channel/${channel.handle}`} onClick={() => setMenuOpen(false)} className="block px-4 py-2.5 text-sm hover:bg-neutral-800">マイチャンネル</Link>
                <button
                  type="button"
                  onClick={() => { logout(); setMenuOpen(false); }}
                  className="block w-full px-4 py-2.5 text-left text-sm hover:bg-neutral-800"
                >
                  ログアウト
                </button>
              </div>
            )}
          </div>
        </>
      )}
      {loginOpen && <LoginModal onClose={() => setLoginOpen(false)} />}
    </div>
  );
}
