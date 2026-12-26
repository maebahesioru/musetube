"use client";
import { useEffect, useRef, useState } from "react";
import Hls from "hls.js";

/**
 * HLS live player for watch pages. Uses native HLS where available
 * (Safari) and hls.js elsewhere. While the stream is live it posts a
 * viewer heartbeat every 10s; when the stream's video flips to a normal
 * archive (kind != 'live') it reloads the page so the VOD player takes over.
 */
export default function LivePlayer({
  videoId,
  src,
  poster,
  initialViewers = 0,
  ended = false,
}: {
  videoId: number;
  src: string;
  poster?: string;
  initialViewers?: number;
  ended?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [viewers, setViewers] = useState(initialViewers);
  const [isEnded, setIsEnded] = useState(ended);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: Hls | null = null;
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else if (Hls.isSupported()) {
      hls = new Hls({ liveSyncDurationCount: 3, maxLiveSyncPlaybackRate: 1.5 });
      hls.loadSource(src);
      hls.attachMedia(video);
    } else {
      video.src = src;
    }
    video.play().catch(() => {
      // Autoplay with sound is commonly blocked: fall back to muted playback.
      video.muted = true;
      video.play().catch(() => undefined);
    });
    return () => { hls?.destroy(); };
  }, [src]);

  useEffect(() => {
    if (ended) return;
    let sid = sessionStorage.getItem("mt_live_session");
    if (!sid) {
      sid = Math.random().toString(36).slice(2) + Date.now().toString(36);
      sessionStorage.setItem("mt_live_session", sid);
    }
    let stopped = false;
    const beat = async () => {
      try {
        const r = await fetch(`/api/videos/${videoId}/heartbeat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId: sid }),
        });
        const j = await r.json();
        if (stopped) return;
        if (typeof j.viewers === "number") setViewers(j.viewers);
        if (j.kind && j.kind !== "live") {
          window.location.reload();
        } else if (j.status === "ended") {
          setIsEnded(true);
        }
      } catch { /* transient network errors are fine */ }
    };
    void beat();
    const t = setInterval(beat, 10_000);
    return () => { stopped = true; clearInterval(t); };
  }, [videoId, ended]);

  return (
    <div className="relative">
      <video
        ref={ref}
        className="aspect-video w-full bg-black"
        controls
        playsInline
        poster={poster}
      />
      <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2">
        <span className="flex items-center gap-1.5 rounded bg-red-600 px-2 py-0.5 text-xs font-bold text-white">
          <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-white" />
          ライブ
        </span>
        {!isEnded && (
          <span className="rounded bg-black/70 px-2 py-0.5 text-xs text-white">{viewers} 人が視聴中</span>
        )}
      </div>
      {isEnded && (
        <p className="mt-2 rounded-lg bg-neutral-900 px-3 py-2 text-sm text-neutral-300">
          このライブ配信は終了しました。アーカイブ動画の準備ができ次第、このページでそのまま視聴できます。
        </p>
      )}
    </div>
  );
}
