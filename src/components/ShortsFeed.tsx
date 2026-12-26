"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Avatar } from "./VideoCard";
import { IconPlay, IconThumbUp, IconThumbDown, IconVolumeHigh, IconVolumeOff } from "./icons";

export type ShortData = {
  id: number; url: string; thumbnail: string | null; title: string;
  likes: number; dislikes: number; views: number;
  channel: { handle: string; name: string; color: string } | null;
};

export default function ShortsFeed({ shorts }: { shorts: ShortData[] }) {
  const feedRef = useRef<HTMLDivElement>(null);
  const videoRefs = useRef(new Map<number, HTMLVideoElement>());
  const manualPause = useRef(new Set<number>());
  const activeRef = useRef<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(shorts[0]?.id ?? null);
  const [pausedIds, setPausedIds] = useState<ReadonlySet<number>>(new Set());
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  mutedRef.current = muted;

  const playOne = (v: HTMLVideoElement) => {
    v.muted = mutedRef.current;
    const p = v.play();
    if (p) p.catch(() => {
      // autoplay with sound blocked: fall back to muted playback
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

  // pause everything while the tab is hidden; resume the visible one on return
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

  return (
    <div ref={feedRef} className="shorts-feed">
      {shorts.map((s, i) => {
        const isPaused = pausedIds.has(s.id);
        return (
          <div key={s.id} data-vid={s.id} className="shorts-item relative flex items-center justify-center bg-black">
            <video
              ref={(el) => { if (el) videoRefs.current.set(s.id, el); else videoRefs.current.delete(s.id); }}
              src={s.url}
              poster={s.thumbnail || undefined}
              className="h-full max-h-full cursor-pointer object-contain"
              loop playsInline preload={i < 3 ? "auto" : "metadata"}
              onClick={() => togglePlay(s.id)}
            />
            {isPaused && activeId === s.id && (
              <button type="button" onClick={() => togglePlay(s.id)} className="absolute inset-0 flex items-center justify-center" aria-label="再生">
                <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-white"><IconPlay size={34} /></span>
              </button>
            )}
            <button
              type="button" onClick={toggleMute}
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-black/50 text-white"
              aria-label={muted ? "ミュート解除" : "ミュート"}
            >
              {muted ? <IconVolumeOff size={22} /> : <IconVolumeHigh size={22} />}
            </button>
            <div className="pointer-events-none absolute bottom-6 left-4 right-16 text-white drop-shadow">
              {s.channel && (
                <Link href={`/channel/${s.channel.handle}`} className="pointer-events-auto mb-2 flex items-center gap-2">
                  <Avatar name={s.channel.name} color={s.channel.color} size={32} />
                  <span className="font-semibold">@{s.channel.handle}</span>
                </Link>
              )}
              <p className="line-clamp-2 font-medium">{s.title}</p>
              <p className="mt-1.5 flex items-center gap-3 text-xs text-neutral-200">
                <span className="flex items-center gap-1"><IconThumbUp size={14} /> {s.likes}</span>
                <span className="flex items-center gap-1"><IconThumbDown size={14} /> {s.dislikes}</span>
                <span>{s.views} 回視聴</span>
              </p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
