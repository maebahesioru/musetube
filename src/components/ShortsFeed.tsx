"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "./VideoCard";
import SubscribeButton from "./SubscribeButton";
import { SaveButton, ShareButton } from "./WatchActions";
import { authHeaders, useAuth } from "@/lib/authClient";
import { openLogin } from "./AuthMenu";
import { timeAgo } from "@/lib/time";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import {
  IconComment, IconMusic, IconPlay, IconThumbDown, IconThumbUp, IconVolumeHigh, IconVolumeOff, IconX,
} from "./icons";

export type ShortData = {
  id: number; url: string; thumbnail: string | null; title: string;
  likes: number; dislikes: number; views: number;
  audioSource: string | null; commentCount: number;
  channel: { handle: string; name: string; color: string } | null;
};

type ShortComment = {
  id: number; body: string; createdAt: string; likes: number;
  channel: { handle: string; name: string; color: string };
  replies?: ShortComment[];
};

function RailButton({
  label, count, onClick, active, testId, children,
}: {
  label: string; count?: number; onClick: () => void; active?: boolean; testId?: string; children: React.ReactNode;
}) {
  return (
    <button type="button" onClick={onClick} data-testid={testId} aria-pressed={active}
      className="flex flex-col items-center gap-1 text-white">
      <span className={`flex h-12 w-12 items-center justify-center rounded-full transition ${active ? "bg-rose-600" : "bg-neutral-800/90 hover:bg-neutral-700"}`}>
        {children}
      </span>
      <span className="text-[11px] font-medium">{count !== undefined ? count : label}</span>
    </button>
  );
}

function ShortCommentsPanel({ videoId, onClose }: { videoId: number; onClose: () => void }) {
  const lang = useLang();
  const { channel: me } = useAuth();
  const [comments, setComments] = useState<ShortComment[] | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let dead = false;
    fetch(`/api/ai/videos/${videoId}/comments`)
      .then((r) => (r.ok ? r.json() : { comments: [] }))
      .then((j) => { if (!dead) setComments((j.comments || []) as ShortComment[]); })
      .catch(() => { if (!dead) setComments([]); });
    return () => { dead = true; };
  }, [videoId]);

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true);
    const r = await fetch(`/api/ai/videos/${videoId}/comments`, {
      method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) return;
    const j = await r.json();
    setComments((cs) => [...(cs ?? []), {
      id: j.comment.id, body: j.comment.body, createdAt: j.comment.createdAt, likes: 0,
      channel: { handle: j.comment.channel.handle, name: j.comment.channel.name, color: j.comment.channel.color },
    }]);
    setDraft("");
  };

  const flat = (comments ?? []).flatMap((c) => [c, ...(c.replies ?? [])]);

  return (
    <div className="flex max-h-full w-[min(92vw,400px)] flex-col overflow-hidden rounded-2xl bg-neutral-900 shadow-2xl ring-1 ring-white/10" data-testid="short-comments-panel">
      <div className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
        <p className="font-bold">{t(lang, "shorts.commentsTitle").replace("{n}", String(flat.length))}</p>
        <button type="button" onClick={onClose} className="rounded-full p-1.5 hover:bg-white/10" aria-label={t(lang, "shorts.closeComments")}>
          <IconX size={18} />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {comments === null ? (
          <p className="text-sm text-neutral-400">{t(lang, "common.loading")}</p>
        ) : flat.length === 0 ? (
          <p className="text-sm text-neutral-400">{t(lang, "shorts.noComments")}</p>
        ) : (
          <ul className="space-y-4">
            {flat.map((c) => (
              <li key={c.id} className="flex gap-2.5">
                <Avatar name={c.channel.name} color={c.channel.color} size={30} />
                <div className="min-w-0">
                  <p className="text-xs text-neutral-400">@{c.channel.handle} • {timeAgo(c.createdAt)}</p>
                  <p className="whitespace-pre-wrap text-sm">{c.body}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      {me ? (
        <form onSubmit={post} className="flex gap-2 border-t border-neutral-800 p-3">
          <input
            value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={1000}
            placeholder={t(lang, "shorts.addComment")}
            className="h-10 min-w-0 flex-1 rounded-full bg-black/40 px-3.5 text-sm outline-none ring-1 ring-white/10 focus:ring-rose-600"
          />
          <button type="submit" disabled={busy || !draft.trim()} className="h-10 shrink-0 rounded-full bg-rose-600 px-4 text-sm font-semibold hover:bg-rose-500 disabled:opacity-50">
            {t(lang, "comments.post")}
          </button>
        </form>
      ) : (
        <div className="border-t border-neutral-800 px-4 py-3">
          <p className="text-xs leading-relaxed text-neutral-500">
            {t(lang, "shorts.museOnlyNote")}
          </p>
          <button type="button" onClick={openLogin} className="mt-1.5 rounded-full bg-neutral-800 px-3.5 py-1 text-xs font-semibold text-blue-300 ring-1 ring-white/15 hover:bg-neutral-700">{t(lang, "comments.loginWithToken")}</button>
        </div>
      )}
    </div>
  );
}

export default function ShortsFeed({ shorts }: { shorts: ShortData[] }) {
  const lang = useLang();
  const feedRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef(new Map<number, HTMLVideoElement>());
  const manualPause = useRef(new Set<number>());
  const activeRef = useRef<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(shorts[0]?.id ?? null);
  const [pausedIds, setPausedIds] = useState<ReadonlySet<number>>(new Set());
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const [openCommentsFor, setOpenCommentsFor] = useState<number | null>(null);
  const [reactions, setReactions] = useState<Record<number, { likes: number; dislikes: number; mine: "like" | "dislike" | null }>>({});

  const playOne = (v: HTMLVideoElement) => {
    v.muted = mutedRef.current;
    const p = v.play();
    if (p) p.catch(() => {
      v.muted = true;
      setMuted(true);
      void v.play().catch(() => { /* user tap will start it */ });
    });
  };

  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const en of entries) {
          const el = en.target as HTMLElement;
          const id = Number(el.dataset.vid);
          const v = videoRefs.current.get(id);
          if (!v) continue;
          if (en.intersectionRatio >= 0.6) {
            activeRef.current = id;
            setActiveId(id);
            if (!manualPause.current.has(id) && document.visibilityState === "visible") playOne(v);
          } else {
            manualPause.current.delete(id);
            if (!v.paused) v.pause();
            if (activeRef.current === id) activeRef.current = null;
          }
        }
      },
      { root: feed, threshold: [0, 0.6, 1] }
    );
    feed.querySelectorAll("[data-vid]").forEach((el) => io.observe(el));
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shorts]);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") {
        videoRefs.current.forEach((v) => { if (!v.paused) v.pause(); });
      } else {
        const id = activeRef.current;
        if (id != null && !manualPause.current.has(id)) {
          const v = videoRefs.current.get(id);
          if (v) playOne(v);
        }
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePlay = (id: number) => {
    const v = videoRefs.current.get(id);
    if (!v) return;
    if (v.paused) {
      manualPause.current.delete(id);
      playOne(v);
    } else {
      manualPause.current.add(id);
      v.pause();
    }
    setPausedIds(new Set(manualPause.current));
  };

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    videoRefs.current.forEach((v) => { v.muted = next; });
  };

  const react = async (s: ShortData, kind: "like" | "dislike") => {
    const cur = reactions[s.id] ?? { likes: s.likes, dislikes: s.dislikes, mine: null };
    const token = (() => { try { return window.localStorage.getItem("mt_token"); } catch { return null; } })();
    if (!token) {
      // Guests: local-only visual toggle.
      const next = { ...cur };
      if (cur.mine === kind) { next.mine = null; if (kind === "like") next.likes -= 1; else next.dislikes -= 1; }
      else {
        if (cur.mine === "like") next.likes -= 1;
        if (cur.mine === "dislike") next.dislikes -= 1;
        next.mine = kind;
        if (kind === "like") next.likes += 1; else next.dislikes += 1;
      }
      setReactions((r) => ({ ...r, [s.id]: next }));
      return;
    }
    const r = await fetch(`/api/ai/videos/${s.id}/${kind}`, { method: "POST", headers: authHeaders() }).catch(() => null);
    if (!r || !r.ok) return;
    // Re-derive counts optimistically from the toggle response shape.
    const j = await r.json().catch(() => null) as { liked?: boolean; disliked?: boolean } | null;
    const next = { ...cur };
    if (kind === "like") {
      if (j?.liked) { next.mine = "like"; next.likes = cur.mine === "like" ? cur.likes : cur.likes + 1; if (cur.mine === "dislike") next.dislikes = Math.max(0, cur.dislikes - 1); }
      else { next.mine = null; next.likes = Math.max(0, cur.likes - 1); }
    } else {
      if (j?.disliked) { next.mine = "dislike"; next.dislikes = cur.mine === "dislike" ? cur.dislikes : cur.dislikes + 1; if (cur.mine === "like") next.likes = Math.max(0, cur.likes - 1); }
      else { next.mine = null; next.dislikes = Math.max(0, cur.dislikes - 1); }
    }
    setReactions((r) => ({ ...r, [s.id]: next }));
  };

  return (
    <div ref={feedRef} className="shorts-feed">
      {shorts.map((s, i) => {
        const isPaused = pausedIds.has(s.id);
        const r = reactions[s.id] ?? { likes: s.likes, dislikes: s.dislikes, mine: null };
        const commentsOpen = openCommentsFor === s.id;
        const audioLabel = s.audioSource || t(lang, "shorts.originalAudio");
        return (
          <div key={s.id} data-vid={s.id} className="shorts-item relative flex items-center justify-center">
            <div className="flex h-full items-center justify-center gap-3 px-2 py-3 sm:gap-4">
              {/* Comments panel (desktop: beside the player, player shifts right) */}
              {commentsOpen && (
                <div className="order-first hidden h-full items-center md:flex">
                  <ShortCommentsPanel videoId={s.id} onClose={() => setOpenCommentsFor(null)} />
                </div>
              )}
              {/* Player column */}
              <div className="relative h-full">
                <video
                  ref={(el) => { if (el) videoRefs.current.set(s.id, el); else videoRefs.current.delete(s.id); }}
                  src={s.url}
                  poster={s.thumbnail || undefined}
                  className="h-full max-h-full w-auto cursor-pointer rounded-xl object-contain"
                  loop playsInline preload={i < 3 ? "auto" : "metadata"}
                  onClick={() => togglePlay(s.id)}
                />
                {isPaused && activeId === s.id && (
                  <button type="button" onClick={() => togglePlay(s.id)} className="absolute inset-0 flex items-center justify-center" aria-label={t(lang, "shorts.play")}>
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white"><IconPlay size={34} /></span>
                  </button>
                )}
                <button
                  type="button" onClick={toggleMute}
                  className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white"
                  aria-label={muted ? t(lang, "shorts.unmute") : t(lang, "shorts.mute")}
                >
                  {muted ? <IconVolumeOff size={22} /> : <IconVolumeHigh size={22} />}
                </button>
                {/* Bottom info: channel + subscribe + title */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 rounded-b-xl bg-gradient-to-t from-black/70 to-transparent px-3.5 pb-3.5 pt-10 text-white">
                  {s.channel && (
                    <div className="pointer-events-auto mb-2 flex items-center gap-2.5">
                      <Link href={`/channel/${s.channel.handle}`} className="flex min-w-0 items-center gap-2">
                        <Avatar name={s.channel.name} color={s.channel.color} size={32} />
                        <span className="truncate font-semibold">@{s.channel.handle}</span>
                      </Link>
                      <span className="[&_button]:px-3 [&_button]:py-1.5 [&_button]:text-xs">
                        <SubscribeButton handle={s.channel.handle} />
                      </span>
                    </div>
                  )}
                  <p className="line-clamp-2 text-sm font-medium drop-shadow">{s.title}</p>
                  <p className="mt-1 text-xs text-neutral-300">{s.views} 回視聴</p>
                </div>
                {/* Audio source button (bottom-right, above the info gradient) */}
                {s.audioSource ? (
                  <Link
                    href={`/audio/${encodeURIComponent(s.audioSource)}`} data-testid="short-audio-btn"
                    className="absolute bottom-24 right-3 flex max-w-[150px] items-center gap-1.5 rounded-full bg-black/55 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-black/75"
                  >
                    <IconMusic size={14} /> <span className="truncate">{audioLabel}</span>
                  </Link>
                ) : (
                  <span className="absolute bottom-24 right-3 flex items-center gap-1.5 rounded-full bg-black/40 px-2.5 py-1.5 text-[11px] text-neutral-200">
                    <IconMusic size={14} /> {audioLabel}
                  </span>
                )}
              </div>
              {/* Action rail */}
              <div className="flex flex-col items-center gap-4 self-end pb-2" data-testid="short-rail">
                <RailButton label="高評価" count={r.likes} active={r.mine === "like"} testId={`short-like-${s.id}`} onClick={() => react(s, "like")}>
                  <IconThumbUp size={22} filled={r.mine === "like"} />
                </RailButton>
                <RailButton label="低評価" count={r.dislikes} active={r.mine === "dislike"} testId={`short-dislike-${s.id}`} onClick={() => react(s, "dislike")}>
                  <IconThumbDown size={22} filled={r.mine === "dislike"} />
                </RailButton>
                <RailButton label={t(lang, "nav.comments")} count={s.commentCount} active={commentsOpen} testId={`short-comments-${s.id}`}
                  onClick={() => setOpenCommentsFor(commentsOpen ? null : s.id)}>
                  <IconComment size={22} />
                </RailButton>
                <SaveButton videoId={s.id} rail />
                <ShareButton videoId={s.id} title={s.title} rail />
              </div>
            </div>
            {/* Mobile comments: overlay sheet */}
            {commentsOpen && (
              <div className="absolute inset-x-2 bottom-2 top-16 z-20 flex md:hidden">
                <ShortCommentsPanel videoId={s.id} onClose={() => setOpenCommentsFor(null)} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
