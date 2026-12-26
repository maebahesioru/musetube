"use client";
import { useEffect, useRef, useState } from "react";
import { IconBookmark, IconCheck, IconDownload, IconLink, IconShare, IconX } from "./icons";
import { getPlayerTime } from "@/lib/playerBus";
import {
  createPlaylist, getPlaylists, getWatchLater, isWatchLater, playlistHas,
  togglePlaylistVideo, toggleWatchLater, useStoreTick, type Playlist,
} from "@/lib/store";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";

function usePopover() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open ]);
  return { open, setOpen, ref };
}

const pillBtn = "flex items-center gap-1.5 rounded-full bg-neutral-800 px-3.5 py-2 text-sm font-medium hover:bg-neutral-700";

/* ---------------- Share ---------------- */

export function ShareButton({ videoId, title, rail = false }: { videoId: number; title: string; rail?: boolean }) {
  const lang = useLang();
  const { open, setOpen, ref } = usePopover();
  const [withStart, setWithStart] = useState(false);
  const [startSec, setStartSec] = useState(0);
  const [copied, setCopied] = useState(false);

  const openPanel = () => {
    setStartSec(Math.floor(getPlayerTime()));
    setOpen((o) => !o);
  };
  const url = typeof window !== "undefined"
    ? `${window.location.origin}/watch/${videoId}${withStart && startSec > 0 ? `?t=${startSec}` : ""}`
    : `/watch/${videoId}`;
  const enc = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const targets = [
    { label: "X", href: `https://twitter.com/intent/tweet?text=${text}&url=${enc}` },
    { label: "LINE", href: `https://social-plugins.line.me/lineit/share?url=${enc}` },
    { label: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${enc}` },
    { label: "はてなブックマーク", href: `https://b.hatena.ne.jp/entry/panel/?url=${enc}` },
  ];
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); } catch {
      const ta = document.createElement("textarea");
      ta.value = url; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };
  const mm = Math.floor(startSec / 60);
  const ss = String(startSec % 60).padStart(2, "0");

  return (
    <div ref={ref} className="relative">
      {rail ? (
        <button type="button" onClick={openPanel} data-testid="btn-share" className="flex flex-col items-center gap-1 text-white" aria-haspopup="dialog" aria-expanded={open}>
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800/90 hover:bg-neutral-700"><IconShare size={22} /></span>
          <span className="text-[11px] font-medium">{t(lang, "watch.share")}</span>
        </button>
      ) : (
        <button type="button" onClick={openPanel} data-testid="btn-share" className={pillBtn} aria-haspopup="dialog" aria-expanded={open}>
          <IconShare size={18} /> {t(lang, "watch.share")}
        </button>
      )}
      {open && (
        <div className={`absolute z-30 w-80 max-w-[92vw] rounded-xl bg-neutral-900 p-3 text-left shadow-2xl ring-1 ring-white/15 ${rail ? "bottom-0 right-full mr-2" : "right-0 top-full mt-2"}`} role="dialog" aria-label={t(lang, "share.title")} data-testid="share-panel">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold">{t(lang, "share.title")}</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-white/10" aria-label={t(lang, "share.close")}><IconX size={16} /></button>
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {targets.map((t) => (
              <a key={t.label} href={t.href} target="_blank" rel="noopener noreferrer"
                className="rounded-full bg-neutral-800 px-3 py-1.5 text-xs font-medium hover:bg-neutral-700">
                {t.label}
              </a>
            ))}
          </div>
          <label className="mb-2 flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" checked={withStart} onChange={(e) => setWithStart(e.target.checked)} className="h-4 w-4 accent-rose-600" data-testid="share-start-check" />
            {t(lang, "share.startAt")} {mm}:{ss}
          </label>
          <div className="flex items-center gap-2">
            <input readOnly value={url} data-testid="share-url"
              className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-[#121212] px-2.5 text-xs outline-none"
              onFocus={(e) => e.target.select()} />
            <button type="button" onClick={copy} data-testid="share-copy"
              className="flex h-9 shrink-0 items-center gap-1 rounded-full bg-neutral-100 px-3 text-xs font-bold text-neutral-900 hover:bg-white">
              {copied ? <><IconCheck size={14} /> {t(lang, "share.copied")}</> : <><IconLink size={14} /> {t(lang, "share.copy")}</>}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------------- Save (unified playlists incl. Watch later) ---------------- */

export function SaveButton({ videoId, rail = false }: { videoId: number; rail?: boolean }) {
  const lang = useLang();
  useStoreTick();
  const { open, setOpen, ref } = usePopover();
  const [newName, setNewName] = useState("");
  const lists: Playlist[] = getPlaylists();
  const later = isWatchLater(videoId);
  const laterCount = getWatchLater().length;

  const create = () => {
    const name = newName.trim();
    if (!name) return;
    const p = createPlaylist(name);
    togglePlaylistVideo(p.id, videoId);
    setNewName("");
  };

  return (
    <div ref={ref} className="relative">
      {rail ? (
        <button type="button" onClick={() => setOpen((o) => !o)} data-testid="btn-save" className="flex flex-col items-center gap-1 text-white" aria-haspopup="dialog" aria-expanded={open}>
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-800/90 hover:bg-neutral-700"><IconBookmark size={22} /></span>
          <span className="text-[11px] font-medium">{t(lang, "watch.save")}</span>
        </button>
      ) : (
        <button type="button" onClick={() => setOpen((o) => !o)} data-testid="btn-save" className={pillBtn} aria-haspopup="dialog" aria-expanded={open}>
          <IconBookmark size={18} /> {t(lang, "watch.save")}
        </button>
      )}
      {open && (
        <div className={`absolute z-30 w-72 max-w-[92vw] rounded-xl bg-neutral-900 p-3 text-left shadow-2xl ring-1 ring-white/15 ${rail ? "bottom-0 right-full mr-2" : "right-0 top-full mt-2"}`} role="dialog" aria-label={t(lang, "save.title")} data-testid="save-panel">
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-bold">{t(lang, "save.toTitle")}</p>
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-white/10" aria-label={t(lang, "share.close")}><IconX size={16} /></button>
          </div>
          <ul className="max-h-56 overflow-y-auto">
            {/* Watch later is presented as one of the lists — same panel, same flow. */}
            <li>
              <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                <input type="checkbox" checked={later} onChange={() => toggleWatchLater(videoId)} className="h-4 w-4 accent-rose-600" data-testid="save-item-watchlater" />
                <span className="min-w-0 flex-1 truncate font-medium">{t(lang, "nav.watchLater")}</span>
                <span className="text-xs text-neutral-500">{t(lang, "save.countItems").replace("{n}", String(laterCount))}</span>
              </label>
            </li>
            {lists.map((pl) => {
              const inside = playlistHas(pl.id, videoId);
              return (
                <li key={pl.id}>
                  <label className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-2 text-sm hover:bg-white/5">
                    <input type="checkbox" checked={inside} onChange={() => togglePlaylistVideo(pl.id, videoId)} className="h-4 w-4 accent-rose-600" data-testid={`save-item-${pl.id}`} />
                    <span className="min-w-0 flex-1 truncate">{pl.name}</span>
                    <span className="text-xs text-neutral-500">{t(lang, "save.countItems").replace("{n}", String(pl.videoIds.length))}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="mt-2 flex items-center gap-2 border-t border-white/10 pt-3">
            <input
              value={newName} onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") create(); }}
              placeholder={t(lang, "save.newPlaylist")} data-testid="save-new-name"
              className="h-9 min-w-0 flex-1 rounded-lg border border-neutral-700 bg-[#121212] px-2.5 text-sm outline-none focus:border-blue-500"
            />
            <button type="button" onClick={create} data-testid="save-new-create"
              className="h-9 shrink-0 rounded-full bg-neutral-100 px-3 text-xs font-bold text-neutral-900 hover:bg-white">
              {t(lang, "save.create")}
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-neutral-500">{t(lang, "save.watchLaterNote")}</p>
        </div>
      )}
    </div>
  );
}

/* ---------------- Download ---------------- */

export function DownloadButton({ url, urlLow, title }: { url: string; urlLow?: string | null; title: string }) {
  const { open, setOpen, ref } = usePopover();
  const fileBase = title.replace(/[\\/:*?"<>|]/g, "_").slice(0, 80) || "video";
  if (!urlLow) {
    return (
      <a href={url} download={`${fileBase}.mp4`} data-testid="btn-download" className={pillBtn}>
        <IconDownload size={18} /> ダウンロード
      </a>
    );
  }
  return (
    <div ref={ref} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} data-testid="btn-download" className={pillBtn} aria-haspopup="menu" aria-expanded={open}>
        <IconDownload size={18} /> ダウンロード
      </button>
      {open && (
        <div className="absolute right-0 top-full z-30 mt-2 w-56 rounded-xl bg-neutral-900 py-1.5 shadow-2xl ring-1 ring-white/15" role="menu" data-testid="download-menu">
          <a href={url} download={`${fileBase}.mp4`} className="block px-3.5 py-2 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            元の画質でダウンロード
          </a>
          <a href={urlLow} download={`${fileBase}-480p.mp4`} className="block px-3.5 py-2 text-sm hover:bg-white/10" onClick={() => setOpen(false)}>
            480p でダウンロード
          </a>
        </div>
      )}
    </div>
  );
}
