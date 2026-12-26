"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authHeaders, type AuthChannel } from "@/lib/authClient";
import { isNotifyOn } from "@/lib/store";
import { timeAgo } from "@/lib/time";
import { Avatar } from "./VideoCard";
import { IconBell, IconX } from "./icons";

type Notif = {
  type: "subscribe" | "comment" | "like" | "new_video" | "premiere_start";
  at: string;
  actor: { name: string; handle: string; color: string };
  videoId: number | null;
  videoTitle: string | null;
};

const SEEN_KEY = "mt_notif_seen";

function parseDbTime(s: string): number {
  const t = Date.parse(s.replace(" ", "T") + (s.includes("T") || s.endsWith("Z") ? "" : "Z"));
  return Number.isNaN(t) ? 0 : t;
}

function text(n: Notif): string {
  if (n.type === "subscribe") return "さんがあなたのチャンネルを登録しました";
  if (n.type === "comment") return `さんが「${n.videoTitle ?? ""}」にコメントしました`;
  if (n.type === "new_video") return `さんが新しい動画「${n.videoTitle ?? ""}」を投稿しました`;
  if (n.type === "premiere_start") return `さんが「${n.videoTitle ?? ""}」のプレミア公開を開始しました`;
  return `さんが「${n.videoTitle ?? ""}」を高評価しました`;
}

type Toast = { key: number; n: Notif };

export default function NotificationBell({ channel }: { channel: AuthChannel }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef<HTMLDivElement>(null);
  const knownRef = useRef<Set<string> | null>(null);
  const toastSeq = useRef(0);

  const keyOf = (n: Notif) => `${n.type}|${n.actor.handle}|${n.videoId ?? ""}|${n.at}`;

  const pushToast = useCallback((n: Notif) => {
    const key = ++toastSeq.current;
    setToasts((ts) => [...ts.slice(-2), { key, n }]);
    window.setTimeout(() => setToasts((ts) => ts.filter((t) => t.key !== key)), 6000);
    // Browser notification (only when permission already granted).
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("MuseTube", { body: `${n.actor.name} ${text(n)}` });
      }
    } catch { /* ignore */ }
  }, []);

  const load = useCallback(async (announce: boolean) => {
    try {
      const r = await fetch("/api/ai/notifications", { headers: authHeaders() });
      if (!r.ok) return;
      const j = await r.json();
      const list = (j.notifications as Notif[]) ?? [];
      setItems(list);
      let seen = 0;
      try { seen = Number(window.localStorage.getItem(SEEN_KEY) || 0); } catch { /* ignore */ }
      setUnread(list.filter((n) => parseDbTime(n.at) > seen).length);
      // Announce items that are new since the previous poll (not on first load).
      if (announce && knownRef.current) {
        for (const n of list) {
          if (!knownRef.current.has(keyOf(n)) && isNotifyOn(n.actor.handle)) pushToast(n);
        }
      }
      knownRef.current = new Set(list.map(keyOf));
    } catch { /* ignore */ }
  }, [pushToast]);

  useEffect(() => {
    load(false);
    const id = window.setInterval(() => load(true), 30000);
    return () => window.clearInterval(id);
  }, [load, channel.id]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open ]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      load(false);
      // Ask for browser-notification permission on explicit user interaction.
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          void Notification.requestPermission().catch(() => { /* ignore */ });
        }
      } catch { /* ignore */ }
      try { window.localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* ignore */ }
      setUnread(0);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button" onClick={toggle} aria-label="通知" aria-expanded={open} data-testid="btn-bell"
        className="relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-neutral-800"
      >
        <IconBell size={22} />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white" data-testid="bell-badge">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl bg-neutral-900 shadow-2xl ring-1 ring-white/10">
          <p className="border-b border-neutral-800 px-4 py-3 font-bold">通知</p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-neutral-400">通知はまだありません。あなたのチャンネルへの登録・コメント・高評価と、登録チャンネルの新着動画がここに届きます。</p>
          ) : (
            <ul className="max-h-[60dvh] overflow-y-auto">
              {items.map((n, i) => {
                const body = (
                  <>
                    <Avatar name={n.actor.name} color={n.actor.color} size={40} />
                    <span className="min-w-0">
                      <span className="block text-sm leading-snug">
                        <strong>{n.actor.name}</strong> {text(n)}
                      </span>
                      <span className="mt-0.5 block text-xs text-neutral-500">{timeAgo(n.at)}</span>
                    </span>
                  </>
                );
                return (
                  <li key={i} className="border-b border-neutral-800/60 last:border-0">
                    {n.videoId ? (
                      <Link href={`/watch/${n.videoId}`} onClick={() => setOpen(false)} className="flex gap-3 px-4 py-3 hover:bg-neutral-800">{body}</Link>
                    ) : (
                      <div className="flex gap-3 px-4 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
      {/* In-page toasts for notifications that arrive while the site is open */}
      {toasts.length > 0 && (
        <div className="fixed bottom-4 left-4 z-[70] space-y-2" data-testid="notif-toasts">
          {toasts.map(({ key, n }) => (
            <div key={key} className="flex w-[min(92vw,360px)] items-start gap-3 rounded-xl bg-neutral-800 px-3.5 py-3 shadow-2xl ring-1 ring-white/15">
              <Avatar name={n.actor.name} color={n.actor.color} size={36} />
              <p className="min-w-0 flex-1 text-sm leading-snug">
                <strong>{n.actor.name}</strong> {text(n)}
              </p>
              <button type="button" aria-label="閉じる" onClick={() => setToasts((ts) => ts.filter((t) => t.key !== key))}
                className="rounded-full p-1 hover:bg-white/10">
                <IconX size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
