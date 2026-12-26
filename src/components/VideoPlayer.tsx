"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  IconPlay, IconPause, IconVolumeHigh, IconVolumeOff, IconFullscreen, IconFullscreenExit,
} from "./icons";
import { recordHistory } from "@/lib/store";

function fmt(t: number) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const s = Math.floor(t % 60), m = Math.floor((t / 60) % 60), h = Math.floor(t / 3600);
  const ss = String(s).padStart(2, "0"), mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export default function VideoPlayer({ src, poster, videoId }: { src: string; poster?: string; videoId?: number }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const seekingRef = useRef(false);
  // Some delivery paths (e.g. Cloudflare cache in front of the origin) ignore
  // Range requests, leaving the video unseekable (seekable.length === 0).
  // Fallback: download the file once and play it from a Blob URL so seeking works.
  const [effectiveSrc, setEffectiveSrc] = useState(src);
  const blobUrlRef = useRef<string | null>(null);
  const restoreRef = useRef<{ time: number; playing: boolean } | null>(null);
  const fallbackTriedRef = useRef(false);

  // record watch history (viewer-side)
  useEffect(() => { if (videoId) recordHistory(videoId); }, [videoId]);

  useEffect(() => {
    setEffectiveSrc(src);
    fallbackTriedRef.current = false;
    restoreRef.current = null;
    return () => {
      if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    };
  }, [src]);

  const maybeBlobFallback = useCallback(() => {
    const v = videoRef.current;
    if (!v || fallbackTriedRef.current || blobUrlRef.current) return;
    if (!Number.isFinite(v.duration) || v.duration === 0) return;
    let seekableEnd = 0;
    try { if (v.seekable.length) seekableEnd = v.seekable.end(v.seekable.length - 1); } catch { /* noop */ }
    if (seekableEnd >= v.duration * 0.95) return; // Range streaming works
    fallbackTriedRef.current = true;
    fetch(src)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error("fetch failed"))))
      .then((blob) => {
        const vv = videoRef.current;
        if (!vv) return;
        const url = URL.createObjectURL(blob);
        blobUrlRef.current = url;
        restoreRef.current = { time: vv.currentTime, playing: !vv.paused };
        setEffectiveSrc(url);
      })
      .catch(() => { /* keep streaming playback as-is */ });
  }, [src]);

  const poke = useCallback(() => {
    setShowUi(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setShowUi(false), 2600);
  }, []);

  useEffect(() => {
    poke();
    const onFs = () => setIsFs(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onFs);
    return () => { document.removeEventListener("fullscreenchange", onFs); if (hideTimer.current) clearTimeout(hideTimer.current); };
  }, [poke]);

  const toggle = useCallback(() => {
    const v = videoRef.current; if (!v) return;
    if (v.paused) { void v.play(); setFlash("play"); } else { v.pause(); setFlash("pause"); }
    setTimeout(() => setFlash(null), 450);
    poke();
  }, [poke]);

  const seekToClientX = useCallback((clientX: number) => {
    const bar = barRef.current, v = videoRef.current;
    if (!bar || !v || !Number.isFinite(v.duration) || v.duration === 0) return;
    const r = bar.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
    v.currentTime = ratio * v.duration;
    setCur(v.currentTime);
  }, []);

  const onBarPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    seekingRef.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    seekToClientX(e.clientX);
  };
  const onBarPointerMove = (e: React.PointerEvent) => { if (seekingRef.current) seekToClientX(e.clientX); };
  const onBarPointerUp = () => { seekingRef.current = false; };

  const skip = (delta: number) => {
    const v = videoRef.current; if (!v) return;
    v.currentTime = Math.min(Math.max(0, v.currentTime + delta), Number.isFinite(v.duration) ? v.duration : v.currentTime + delta);
    poke();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = videoRef.current; if (!v) return;
    if (e.key === " " || e.key.toLowerCase() === "k") { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); skip(5); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); skip(-5); }
    else if (e.key === "ArrowUp") { e.preventDefault(); const nv = Math.min(1, v.volume + 0.1); v.volume = nv; setVolume(nv); }
    else if (e.key === "ArrowDown") { e.preventDefault(); const nv = Math.max(0, v.volume - 0.1); v.volume = nv; setVolume(nv); }
    else if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFs(); }
    else if (e.key.toLowerCase() === "m") { e.preventDefault(); v.muted = !v.muted; setMuted(v.muted); }
  };

  const toggleFs = () => {
    const w = wrapRef.current; if (!w) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void w.requestFullscreen?.();
  };

  const onVolume = (e: React.ChangeEvent<HTMLInputElement>) => {
    const v = videoRef.current; if (!v) return;
    const nv = Number(e.target.value);
    v.volume = nv; v.muted = nv === 0; setVolume(nv); setMuted(nv === 0);
  };
  const toggleMute = () => {
    const v = videoRef.current; if (!v) return;
    v.muted = !v.muted; setMuted(v.muted);
  };

  const pct = dur > 0 ? (cur / dur) * 100 : 0;
  const bufPct = dur > 0 ? (buffered / dur) * 100 : 0;
  const uiVisible = showUi || !playing;

  return (
    <div
      ref={wrapRef}
      className="group relative aspect-video w-full select-none bg-black outline-none"
      onMouseMove={poke}
      onMouseLeave={() => playing && setShowUi(false)}
      onClick={toggle}
      onDoubleClick={(e) => {
        const r = (e.currentTarget as HTMLDivElement).getBoundingClientRect();
        skip(e.clientX - r.left < r.width / 2 ? -10 : 10);
      }}
      tabIndex={0}
      onKeyDown={onKeyDown}
      role="application"
      aria-label="動画プレイヤー"
    >
      <video
        ref={videoRef}
        src={effectiveSrc}
        poster={poster}
        autoPlay
        playsInline
        className="h-full w-full"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onTimeUpdate={(e) => setCur(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDur(v.duration); setVolume(v.volume);
          if (restoreRef.current) {
            const r = restoreRef.current; restoreRef.current = null;
            try { v.currentTime = r.time; } catch { /* noop */ }
            if (r.playing) void v.play().catch(() => { /* autoplay policy */ });
          } else {
            setTimeout(maybeBlobFallback, 1200);
          }
        }}
        onDurationChange={(e) => setDur(e.currentTarget.duration)}
        onProgress={(e) => {
          const v = e.currentTarget;
          try { if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1)); } catch { /* noop */ }
        }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
      />
      {/* center flash */}
      {flash && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/60 text-white">
            {flash === "play" ? <IconPlay size={34} /> : <IconPause size={34} />}
          </span>
        </div>
      )}
      {/* paused big button */}
      {!playing && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-[68px] w-[68px] items-center justify-center rounded-full bg-black/55 text-white">
            <IconPlay size={38} />
          </span>
        </div>
      )}
      {/* bottom controls */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-3 pb-2 pt-10 transition-opacity duration-200 ${uiVisible ? "opacity-100" : "pointer-events-none opacity-0"}`}
        onClick={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
      >
        {/* seek bar */}
        <div
          ref={barRef}
          className="group/bar relative flex h-5 cursor-pointer items-center"
          onPointerDown={onBarPointerDown}
          onPointerMove={onBarPointerMove}
          onPointerUp={onBarPointerUp}
        >
          <div className="relative h-[3px] w-full rounded bg-white/25 transition-all group-hover/bar:h-[5px]">
            <div className="absolute inset-y-0 left-0 rounded bg-white/35" style={{ width: `${bufPct}%` }} />
            <div className="absolute inset-y-0 left-0 rounded bg-[#f03]" style={{ width: `${pct}%` }} />
            <div
              className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#f03] opacity-0 shadow transition-opacity group-hover/bar:opacity-100"
              style={{ left: `${pct}%` }}
            />
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-white">
          <button type="button" onClick={toggle} className="rounded-full p-2 hover:bg-white/10" aria-label={playing ? "一時停止" : "再生"}>
            {playing ? <IconPause size={26} /> : <IconPlay size={26} />}
          </button>
          <button type="button" onClick={() => skip(10)} className="rounded-full px-2 py-1 text-xs font-semibold hover:bg-white/10" aria-label="10秒進む">+10</button>
          <div className="group/vol flex items-center">
            <button type="button" onClick={toggleMute} className="rounded-full p-2 hover:bg-white/10" aria-label={muted ? "ミュート解除" : "ミュート"}>
              {muted || volume === 0 ? <IconVolumeOff size={24} /> : <IconVolumeHigh size={24} />}
            </button>
            <input
              type="range" min={0} max={1} step={0.05} value={muted ? 0 : volume}
              onChange={onVolume}
              className="w-0 cursor-pointer accent-[#f03] opacity-0 transition-all duration-200 group-hover/vol:w-20 group-hover/vol:opacity-100"
              aria-label="音量"
            />
          </div>
          <span className="ml-1 text-xs tabular-nums text-neutral-200">{fmt(cur)} / {fmt(dur)}</span>
          <span className="flex-1" />
          <button type="button" onClick={toggleFs} className="rounded-full p-2 hover:bg-white/10" aria-label="全画面">
            {isFs ? <IconFullscreenExit size={24} /> : <IconFullscreen size={24} />}
          </button>
        </div>
      </div>
    </div>
  );
}
