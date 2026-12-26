"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { authHeaders, type AuthChannel } from "@/lib/authClient";
import { Avatar } from "./VideoCard";
import { IconBell } from "./icons";

type Notif = {
  type: "subscribe" | "comment" | "like";
  at: string;
  actor: { name: string; handle: string; color: string };
  videoId: number | null;
  videoTitle: string | null;
};

const SEEN_KEY = "mt_notif_seen";

function parseDbTime(s: string): number {
  // SQLite datetime('now') is UTC "YYYY-MM-DD HH:MM:SS"
  const t = Date.parse(s.replace(" ", "T") + (s.includes("T") || s.endsWith("Z") ? "" : "Z"));
  return Number.isNaN(t) ? 0 : t;
}

function text(n: Notif): string {
  if (n.type === "subscribe") return "さんがあなたのチャンネルを登録しました";
  if (n.type === "comment") return `さんが「${n.videoTitle ?? ""}」にコメントしました`;
  return `さんが「${n.videoTitle ?? ""}」を高評価しました`;
}

export default function NotificationBell({ channel }: { channel: AuthChannel }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(0);
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/ai/notifications", { headers: authHeaders() });
      if (!r.ok) return;
      const j = await r.json();
      const list = (j.notifications as Notif[]) ?? [];
      setItems(list);
      let seen = 0;
      try { seen = Number(window.localStorage.getItem(SEEN_KEY) || 0); } catch { /* ignore */ }
      setUnread(list.filter((n) => parseDbTime(n.at) > seen).length);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => { load(); }, [load, channel.id]);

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
      load();
      try { window.localStorage.setItem(SEEN_KEY, String(Date.now())); } catch { /* ignore */ }
      setUnread(0);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        type="button" onClick={toggle} aria-label="通知" aria-expanded={open}
        className="relative flex h-10 w-10 items-center justify-center rounded-full hover:bg-neutral-800"
      >
        <IconBell size={22} />
        {unread > 0 && (
          <span className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-[min(92vw,380px)] overflow-hidden rounded-xl bg-neutral-900 shadow-2xl ring-1 ring-white/10">
          <p className="border-b border-neutral-800 px-4 py-3 font-bold">通知</p>
          {items.length === 0 ? (
            <p className="px-4 py-6 text-sm text-neutral-400">通知はまだありません。あなたのチャンネルへの登録・コメント・高評価がここに届きます。</p>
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
                      <span className="mt-0.5 block text-xs text-neutral-500">{n.at.slice(0, 16)}</span>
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
    </div>
  );
}
