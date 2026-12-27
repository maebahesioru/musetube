"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  IconPlay, IconPause, IconVolumeHigh, IconVolumeOff, IconFullscreen, IconFullscreenExit,
  IconRewind10, IconForward10, IconCC, IconGear, IconCheck,
} from "./icons";
import { recordHistory } from "@/lib/store";
import { SEEK_EVENT, setPlayerTime } from "@/lib/playerBus";

function fmt(t: number) {
  if (!Number.isFinite(t) || t < 0) t = 0;
  const s = Math.floor(t % 60), m = Math.floor((t / 60) % 60), h = Math.floor(t / 3600);
  const ss = String(s).padStart(2, "0"), mm = h > 0 ? String(m).padStart(2, "0") : String(m);
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 3, 4, 8, 16];
const SLEEP_OPTIONS = [0, 5, 10, 15, 30, 45, 60];

type PlayerSettings = { normalize: boolean; boost: boolean; ambient: boolean; rate: number; quality: "orig" | "high" | "low" };
const SETTINGS_KEY = "mt_player_settings";
const DEFAULT_SETTINGS: PlayerSettings = { normalize: false, boost: false, ambient: false, rate: 1, quality: "high" };

function loadSettings(): PlayerSettings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...(JSON.parse(raw) as Partial<PlayerSettings>) };
  } catch { /* ignore */ }
  return DEFAULT_SETTINGS;
}

type Props = {
  src: string;
  srcLow?: string | null;
  poster?: string;
  videoId?: number;
  subtitle?: string | null;
  subtitleAuto?: boolean;
  nextUrl?: string | null;
  initialTime?: number;
  /** Server-known duration (seconds); shown until real metadata arrives. */
  durationHint?: number;
  /** Real stored-file resolution (probed server-side from the actual file,
   *  NOT the DB columns, which can disagree with the compressed file). */
  realWidth?: number; realHeight?: number;
  /** Low-variant real height (probed from the actual -480 file). */
  lowHeight?: number;
  /** Original (pre-compression) file, when one is kept. */
  srcOriginal?: string | null; origWidth?: number; origHeight?: number;
};

export default function VideoPlayer({ src, srcLow, poster, videoId, subtitle, subtitleAuto, nextUrl, initialTime, durationHint, realWidth, realHeight, lowHeight, srcOriginal, origWidth, origHeight }: Props) {
  const router = useRouter();
  const wrapRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const ambientRef = useRef<HTMLCanvasElement>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);
  const [cur, setCur] = useState(0);
  const [dur, setDur] = useState(durationHint && durationHint > 0 ? durationHint : 0);
  const durFixRef = useRef(false);
  const [buffered, setBuffered] = useState(0);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);
  const [isFs, setIsFs] = useState(false);
  const [showUi, setShowUi] = useState(true);
  const [flash, setFlash] = useState<"play" | "pause" | null>(null);
  const seekingRef = useRef(false);
  const [effectiveSrc, setEffectiveSrc] = useState(src);
  const [actualH, setActualH] = useState(0); // videoHeight of the file actually loaded
  const blobUrlRef = useRef<string | null>(null);
  const restoreRef = useRef<{ time: number; playing: boolean } | null>(null);
  const fallbackTriedRef = useRef(false);

  // --- feature states (persisted) ---
  const [settings, setSettings] = useState<PlayerSettings>(DEFAULT_SETTINGS);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsView, setSettingsView] = useState<"main" | "speed" | "quality" | "sleep">("main");
  const [ccOn, setCcOn] = useState(false);
  const [autoplay, setAutoplay] = useState(true);
  const [sleepMin, setSleepMin] = useState(0);
  const sleepTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // WebAudio graph for normalize / boost
  const audioRef = useRef<{ ctx: AudioContext; gain: GainNode; comp: DynamicsCompressorNode } | null>(null);

  useEffect(() => {
    setSettings(loadSettings());
    try {
      setCcOn(window.localStorage.getItem("mt_cc") === "1");
      setAutoplay(window.localStorage.getItem("mt_autoplay") !== "0");
    } catch { /* ignore */ }
  }, []);

  const saveSettings = (next: PlayerSettings) => {
    setSettings(next);
    try { window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
  };

  // record watch history (viewer-side)
  useEffect(() => { if (videoId) recordHistory(videoId); }, [videoId]);

  const srcFor = (q: PlayerSettings["quality"]) => (q === "low" && srcLow ? srcLow : q === "orig" && srcOriginal ? srcOriginal : src);
  useEffect(() => {
    setEffectiveSrc(srcFor(settings.quality));
    fallbackTriedRef.current = false;
    restoreRef.current = null;
    return () => {
      if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [src, srcLow]);

  const maybeBlobFallback = useCallback(() => {
    const v = videoRef.current;
    if (!v || fallbackTriedRef.current || blobUrlRef.current) return;
    if (!Number.isFinite(v.duration) || v.duration === 0) return;
    let seekableEnd = 0;
    try { if (v.seekable.length) seekableEnd = v.seekable.end(v.seekable.length - 1); } catch { /* noop */ }
    if (seekableEnd >= v.duration * 0.95) return;
    fallbackTriedRef.current = true;
    const current = srcFor(settings.quality);
    fetch(current)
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
  }, [src, srcLow, srcOriginal, settings.quality]);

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

  // seek requests from timestamp comments etc.
  useEffect(() => {
    const f = (e: Event) => {
      const v = videoRef.current;
      const sec = (e as CustomEvent<{ seconds: number }>).detail?.seconds;
      if (!v || typeof sec !== "number") return;
      v.currentTime = sec;
      void v.play().catch(() => { /* ignore */ });
      poke();
    };
    window.addEventListener(SEEK_EVENT, f);
    return () => window.removeEventListener(SEEK_EVENT, f);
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

  // ---- audio processing (normalize / boost) ----
  const ensureAudio = useCallback(() => {
    const v = videoRef.current;
    if (!v || audioRef.current) return audioRef.current;
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const source = ctx.createMediaElementSource(v);
      const gain = ctx.createGain();
      const comp = ctx.createDynamicsCompressor();
      source.connect(gain);
      gain.connect(comp);
      comp.connect(ctx.destination);
      audioRef.current = { ctx, gain, comp };
      return audioRef.current;
    } catch { return null; }
  }, []);

  const applyAudio = useCallback((s: PlayerSettings) => {
    if (!s.normalize && !s.boost) return;
    const a = ensureAudio();
    if (!a) return;
    void a.ctx.resume().catch(() => { /* ignore */ });
    a.gain.gain.value = s.boost ? 2.2 : 1;
    if (s.normalize) {
      a.comp.threshold.value = -24; a.comp.knee.value = 30; a.comp.ratio.value = 12;
      a.comp.attack.value = 0.003; a.comp.release.value = 0.25;
    } else {
      a.comp.threshold.value = 0; a.comp.knee.value = 0; a.comp.ratio.value = 1;
      a.comp.attack.value = 0; a.comp.release.value = 0.25;
    }
  }, [ensureAudio]);

  useEffect(() => { applyAudio(settings); }, [settings, applyAudio]);

  // ---- ambient mode: draw frames to a blurred canvas behind the video ----
  useEffect(() => {
    if (!settings.ambient) return;
    const id = window.setInterval(() => {
      const v = videoRef.current, c = ambientRef.current;
      if (!v || !c || v.readyState < 2) return;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      try { ctx.drawImage(v, 0, 0, c.width, c.height); } catch { /* tainted or not ready */ }
    }, 120);
    return () => window.clearInterval(id);
  }, [settings.ambient]);

  // ---- subtitles ----
  const applyCc = useCallback((on: boolean) => {
    const v = videoRef.current;
    if (!v || !v.textTracks.length) return;
    v.textTracks[0].mode = on ? "showing" : "hidden";
  }, []);
  useEffect(() => { applyCc(ccOn); }, [ccOn, applyCc, effectiveSrc]);
  const toggleCc = () => {
    const next = !ccOn;
    setCcOn(next);
    try { window.localStorage.setItem("mt_cc", next ? "1" : "0"); } catch { /* ignore */ }
    applyCc(next);
  };

  // ---- autoplay ----
  const toggleAutoplay = () => {
    const next = !autoplay;
    setAutoplay(next);
    try { window.localStorage.setItem("mt_autoplay", next ? "1" : "0"); } catch { /* ignore */ }
  };
  const onEnded = () => {
    setPlaying(false);
    if (autoplay && nextUrl) router.push(nextUrl);
  };

  // ---- sleep timer ----
  const setSleep = (min: number) => {
    setSleepMin(min);
    if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current);
    if (min > 0) {
      sleepTimerRef.current = setTimeout(() => {
        videoRef.current?.pause();
        setSleepMin(0);
      }, min * 60 * 1000);
    }
  };
  useEffect(() => () => { if (sleepTimerRef.current) clearTimeout(sleepTimerRef.current); }, []);

  // ---- quality switch ----
  const setQuality = (q: PlayerSettings["quality"]) => {
    if (q === settings.quality) return;
    const v = videoRef.current;
    if (v) restoreRef.current = { time: v.currentTime, playing: !v.paused };
    if (blobUrlRef.current) { URL.revokeObjectURL(blobUrlRef.current); blobUrlRef.current = null; }
    fallbackTriedRef.current = false;
    saveSettings({ ...settings, quality: q });
    setEffectiveSrc(srcFor(q));
  };

  const setRate = (r: number) => {
    saveSettings({ ...settings, rate: r });
    if (videoRef.current) videoRef.current.playbackRate = r;
  };

  // close settings panel on outside click
  useEffect(() => {
    if (!settingsOpen) return;
    const onDoc = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) setSettingsOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [settingsOpen]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = videoRef.current; if (!v) return;
    if (e.key === " " || e.key.toLowerCase() === "k") { e.preventDefault(); toggle(); }
    else if (e.key === "ArrowRight") { e.preventDefault(); skip(5); }
    else if (e.key === "ArrowLeft") { e.preventDefault(); skip(-5); }
    else if (e.key === "ArrowUp") { e.preventDefault(); const nv = Math.min(1, v.volume + 0.1); v.volume = nv; setVolume(nv); }
    else if (e.key === "ArrowDown") { e.preventDefault(); const nv = Math.max(0, v.volume - 0.1); v.volume = nv; setVolume(nv); }
    else if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFs(); }
    else if (e.key.toLowerCase() === "m") { e.preventDefault(); v.muted = !v.muted; setMuted(v.muted); }
    else if (e.key.toLowerCase() === "c" && subtitle) { e.preventDefault(); toggleCc(); }
  };

  const toggleFs = () => {
    const w = wrapRef.current; if (!w) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void w.requestFullscreen?.();
  };

  /**
   * Duration handling: some files report duration=Infinity (or metadata loads
   * late) which used to leave the readout stuck at "0:00 / 0:00". Seeking far
   * past the end forces the browser to compute the real duration; we then
   * restore the intended start position.
   */
  const handleDuration = useCallback((v: HTMLVideoElement) => {
    if (Number.isFinite(v.duration) && v.duration > 0) {
      setDur(v.duration);
      if (durFixRef.current) {
        durFixRef.current = false;
        if (v.currentTime > v.duration - 0.5) {
          try { v.currentTime = initialTime ?? 0; } catch { /* noop */ }
        }
      }
    } else if (v.duration === Infinity && !durFixRef.current) {
      durFixRef.current = true;
      try { v.currentTime = 1e101; } catch { /* noop */ }
    }
  }, [initialTime]);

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
  const storedLabel = realHeight ? `${realHeight}p` : realWidth ? `${realWidth}×${realHeight}` : "保存版";
  const lowLabel = lowHeight ? `${lowHeight}p` : "480p";
  const origLabel = origHeight ? `${origHeight}p` : "原版";
  const measuredLabel = actualH ? `${actualH}p` : null;
  const qualityLabel = settings.quality === "low" ? (measuredLabel ?? lowLabel)
    : settings.quality === "orig" && srcOriginal ? `${origLabel}（原版）`
    : `${measuredLabel ?? storedLabel}（保存版）`;

  const toggleRow = (label: string, on: boolean, onClick: () => void, testId?: string) => (
    <button type="button" onClick={onClick} data-testid={testId} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10" aria-pressed={on}>
      <span className="flex-1">{label}</span>
      <span className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? "bg-rose-600" : "bg-white/25"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${on ? "left-[18px]" : "left-0.5"}`} />
      </span>
    </button>
  );
  const navRow = (label: string, value: string, view: "speed" | "quality" | "sleep", testId?: string) => (
    <button type="button" onClick={() => setSettingsView(view)} data-testid={testId} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
      <span className="flex-1">{label}</span>
      <span className="text-xs text-neutral-400">{value}</span>
      <span className="text-neutral-500">›</span>
    </button>
  );

  return (
    <div
      ref={wrapRef}
      className="group relative isolate aspect-video w-full select-none rounded-xl bg-black outline-none"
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
      {settings.ambient && (
        <canvas ref={ambientRef} width={64} height={36} aria-hidden
          className="pointer-events-none absolute -inset-8 -z-10 h-[calc(100%+4rem)] w-[calc(100%+4rem)] opacity-50 blur-3xl saturate-150" />
      )}
      <video
        ref={videoRef}
        src={effectiveSrc}
        poster={poster}
        autoPlay
        playsInline
        className="h-full w-full rounded-xl"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={onEnded}
        onTimeUpdate={(e) => { setCur(e.currentTarget.currentTime); setPlayerTime(e.currentTarget.currentTime); }}
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          if (v.videoHeight) setActualH(v.videoHeight);
          handleDuration(v); setVolume(v.volume);
          v.playbackRate = settings.rate;
          applyCc(ccOn);
          if (restoreRef.current) {
            const r = restoreRef.current; restoreRef.current = null;
            try { v.currentTime = r.time; } catch { /* noop */ }
            if (r.playing) void v.play().catch(() => { /* autoplay policy */ });
          } else if (initialTime && initialTime > 0) {
            try { v.currentTime = initialTime; } catch { /* noop */ }
          } else {
            setTimeout(maybeBlobFallback, 1200);
          }
        }}
        onDurationChange={(e) => handleDuration(e.currentTarget)}
        onProgress={(e) => {
          const v = e.currentTarget;
          try { if (v.buffered.length) setBuffered(v.buffered.end(v.buffered.length - 1)); } catch { /* noop */ }
        }}
        onVolumeChange={(e) => { setVolume(e.currentTarget.volume); setMuted(e.currentTarget.muted); }}
      >
        {subtitle && <track kind="subtitles" src={subtitle} srcLang="ja" label={subtitleAuto ? "日本語（自動生成）" : "日本語"} />}
      </video>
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
      {/* settings panel */}
      {settingsOpen && (
        <div
          ref={panelRef}
          className="absolute bottom-16 right-2 z-30 w-72 max-w-[92vw] rounded-xl bg-neutral-900/95 py-2 text-sm text-white shadow-2xl ring-1 ring-white/15 backdrop-blur"
          onClick={(e) => e.stopPropagation()}
          onDoubleClick={(e) => e.stopPropagation()}
          data-testid="settings-panel"
        >
          {settingsView === "main" && (
            <>
              {toggleRow("音量の一定化（ノーマライズ）", settings.normalize, () => saveSettings({ ...settings, normalize: !settings.normalize }), "set-normalize")}
              {toggleRow("音声ブースト", settings.boost, () => saveSettings({ ...settings, boost: !settings.boost }), "set-boost")}
              {toggleRow("シネマティックライティング（アンビエント）", settings.ambient, () => saveSettings({ ...settings, ambient: !settings.ambient }), "set-ambient")}
              {subtitle && toggleRow("字幕", ccOn, toggleCc, "set-cc")}
              <div className="my-1 border-t border-white/10" />
              {navRow("スリープタイマー", sleepMin === 0 ? "オフ" : `${sleepMin}分`, "sleep", "set-sleep")}
              {navRow("再生速度", settings.rate === 1 ? "通常" : `${settings.rate}倍`, "speed", "set-speed")}
              {navRow("画質", qualityLabel, "quality", "set-quality")}
            </>
          )}
          {settingsView === "speed" && (
            <>
              <button type="button" onClick={() => setSettingsView("main")} className="mb-1 flex w-full items-center gap-2 px-3 py-1.5 text-left text-neutral-300 hover:bg-white/10">‹ 再生速度</button>
              <div className="max-h-64 overflow-y-auto">
                {RATES.map((r) => (
                  <button key={r} type="button" onClick={() => setRate(r)} data-testid={`rate-${r}`}
                    className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
                    <span className="w-5">{settings.rate === r && <IconCheck size={16} />}</span>
                    {r === 1 ? "通常" : `${r}倍`}
                  </button>
                ))}
              </div>
            </>
          )}
          {settingsView === "quality" && (
            <>
              <button type="button" onClick={() => setSettingsView("main")} className="mb-1 flex w-full items-center gap-2 px-3 py-1.5 text-left text-neutral-300 hover:bg-white/10">‹ 画質</button>
              {srcOriginal && (
                <button type="button" onClick={() => setQuality("orig")} data-testid="quality-orig"
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
                  <span className="w-5">{settings.quality === "orig" && <IconCheck size={16} />}</span>
                  {origLabel}（原版・アップロード時の解像度）
                </button>
              )}
              <button type="button" onClick={() => setQuality("high")} data-testid="quality-high"
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
                <span className="w-5">{settings.quality === "high" && <IconCheck size={16} />}</span>
                {storedLabel}（保存版{realWidth && realHeight ? ` ${realWidth}×${realHeight}` : ""}）
              </button>
              {srcLow ? (
                <button type="button" onClick={() => setQuality("low")} data-testid="quality-low"
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
                  <span className="w-5">{settings.quality === "low" && <IconCheck size={16} />}</span>
                  {lowLabel}（データ節約）
                </button>
              ) : (
                <p className="px-3 py-2 text-xs leading-relaxed text-neutral-400">この動画には低画質版がありません（保存版{srcOriginal ? "と原版" : ""}のみ）。</p>
              )}
            </>
          )}
          {settingsView === "sleep" && (
            <>
              <button type="button" onClick={() => setSettingsView("main")} className="mb-1 flex w-full items-center gap-2 px-3 py-1.5 text-left text-neutral-300 hover:bg-white/10">‹ スリープタイマー</button>
              {SLEEP_OPTIONS.map((m) => (
                <button key={m} type="button" onClick={() => setSleep(m)} data-testid={`sleep-${m}`}
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-white/10">
                  <span className="w-5">{sleepMin === m && <IconCheck size={16} />}</span>
                  {m === 0 ? "オフ" : `${m}分後に停止`}
                </button>
              ))}
            </>
          )}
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
          <button type="button" onClick={() => skip(-10)} data-testid="btn-skip-back" className="rounded-full p-2 hover:bg-white/10" aria-label="10秒戻る">
            <IconRewind10 size={26} />
          </button>
          <button type="button" onClick={toggle} data-testid="btn-play" className="rounded-full p-2 hover:bg-white/10" aria-label={playing ? "一時停止" : "再生"}>
            {playing ? <IconPause size={26} /> : <IconPlay size={26} />}
          </button>
          <button type="button" onClick={() => skip(10)} data-testid="btn-skip-fwd" className="rounded-full p-2 hover:bg-white/10" aria-label="10秒進む">
            <IconForward10 size={26} />
          </button>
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
          <button
            type="button" onClick={toggleAutoplay} data-testid="btn-autoplay" aria-pressed={autoplay} aria-label="自動再生" title={`自動再生: ${autoplay ? "オン" : "オフ"}`}
            className="flex items-center rounded-full p-1.5 hover:bg-white/10"
          >
            <span className={`relative h-5 w-10 rounded-full transition ${autoplay ? "bg-white/40" : "bg-white/20"}`}>
              <span className={`absolute top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-white text-black transition-all ${autoplay ? "left-[22px]" : "left-0.5 opacity-70"}`}>
                {autoplay ? <IconPlay size={9} /> : <IconPause size={9} />}
              </span>
            </span>
          </button>
          {subtitle && (
            <button
              type="button" onClick={toggleCc} data-testid="btn-cc" aria-pressed={ccOn} aria-label="字幕"
              className={`relative rounded-full p-2 hover:bg-white/10 ${ccOn ? "text-white" : "text-white/60"}`}
            >
              <IconCC size={24} />
              {ccOn && <span className="absolute inset-x-2 bottom-0.5 h-0.5 rounded bg-[#f03]" />}
            </button>
          )}
          <button
            type="button" data-testid="btn-settings" aria-label="設定" aria-expanded={settingsOpen}
            onClick={() => { setSettingsOpen((o) => !o); setSettingsView("main"); poke(); }}
            className={`rounded-full p-2 transition hover:bg-white/10 ${settingsOpen ? "rotate-30" : ""}`}
          >
            <IconGear size={24} />
          </button>
          <button type="button" onClick={toggleFs} className="rounded-full p-2 hover:bg-white/10" aria-label="全画面">
            {isFs ? <IconFullscreenExit size={24} /> : <IconFullscreen size={24} />}
          </button>
        </div>
      </div>
    </div>
  );
}
