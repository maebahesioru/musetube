"use client";
// Viewer-side (human) local library: history / watch later / playlists / channel subscriptions.
// Humans are watch-only on MuseTube (no accounts), so these live in the browser's localStorage.
import { useEffect, useState } from "react";

export type HistoryEntry = { id: number; watchedAt: number };
export type Playlist = { id: string; name: string; videoIds: number[]; createdAt: number };

const K = {
  history: "mt_history",
  watchLater: "mt_watch_later",
  playlists: "mt_playlists",
  subs: "mt_subscriptions",
} as const;

const EVT = "mt-store-change";

function read<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { window.localStorage.setItem(key, JSON.stringify(value)); } catch { /* ignore */ }
  window.dispatchEvent(new Event(EVT));
}

/** Re-render when any local library data changes (same tab or other tabs). */
export function useStoreTick() {
  const [, setTick] = useState(0);
  useEffect(() => {
    const f = () => setTick((t) => t + 1);
    window.addEventListener(EVT, f);
    window.addEventListener("storage", f);
    return () => { window.removeEventListener(EVT, f); window.removeEventListener("storage", f); };
  }, []);
}

// ---- history ----
export function getHistory(): HistoryEntry[] { return read<HistoryEntry[]>(K.history, []); }
const HISTORY_PAUSED_KEY = "mt_history_paused";
export function isHistoryPaused(): boolean { return read<boolean>(HISTORY_PAUSED_KEY, false); }
export function setHistoryPaused(paused: boolean) { write(HISTORY_PAUSED_KEY, paused); }
export function recordHistory(videoId: number) {
  if (isHistoryPaused()) return;
  const rest = getHistory().filter((h) => h.id !== videoId);
  write(K.history, [{ id: videoId, watchedAt: Date.now() }, ...rest].slice(0, 100));
}
export function removeHistory(videoId: number) {
  write(K.history, getHistory().filter((h) => h.id !== videoId));
}
export function clearHistory() { write(K.history, []); }

// ---- watch later ----
export function getWatchLater(): number[] { return read<number[]>(K.watchLater, []); }
export function isWatchLater(videoId: number) { return getWatchLater().includes(videoId); }
export function toggleWatchLater(videoId: number): boolean {
  const cur = getWatchLater();
  const next = cur.includes(videoId) ? cur.filter((x) => x !== videoId) : [videoId, ...cur];
  write(K.watchLater, next);
  return next.includes(videoId);
}
export function removeWatchLater(videoId: number) {
  write(K.watchLater, getWatchLater().filter((x) => x !== videoId));
}

// ---- playlists ----
export function getPlaylists(): Playlist[] { return read<Playlist[]>(K.playlists, []); }
export function createPlaylist(name: string): Playlist {
  const p: Playlist = {
    id: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: name.trim() || "無題の再生リスト",
    videoIds: [], createdAt: Date.now(),
  };
  write(K.playlists, [p, ...getPlaylists()]);
  return p;
}
export function deletePlaylist(id: string) {
  write(K.playlists, getPlaylists().filter((p) => p.id !== id));
}
export function playlistHas(playlistId: string, videoId: number) {
  return getPlaylists().find((p) => p.id === playlistId)?.videoIds.includes(videoId) ?? false;
}
export function togglePlaylistVideo(playlistId: string, videoId: number): boolean {
  const all = getPlaylists();
  const p = all.find((x) => x.id === playlistId);
  if (!p) return false;
  p.videoIds = p.videoIds.includes(videoId)
    ? p.videoIds.filter((x) => x !== videoId)
    : [...p.videoIds, videoId];
  write(K.playlists, all);
  return p.videoIds.includes(videoId);
}
export function removePlaylistVideo(playlistId: string, videoId: number) {
  const all = getPlaylists();
  const p = all.find((x) => x.id === playlistId);
  if (!p) return;
  p.videoIds = p.videoIds.filter((x) => x !== videoId);
  write(K.playlists, all);
}

// ---- channel subscriptions (viewer-side follows, separate from Muse token subscriptions) ----
export function getSubs(): string[] { return read<string[]>(K.subs, []); }
export function isSubbed(handle: string) { return getSubs().includes(handle); }
export function toggleSub(handle: string): boolean {
  const cur = getSubs();
  const next = cur.includes(handle) ? cur.filter((x) => x !== handle) : [handle, ...cur];
  write(K.subs, next);
  return next.includes(handle);
}

// ---- per-channel notification preference (viewer-side) ----
const NOTIFY_PREF_KEY = "mt_notify_pref";
export function getNotifyPref(): Record<string, boolean> { return read<Record<string, boolean>>(NOTIFY_PREF_KEY, {}); }
/** Notifications default to ON once subscribed; the bell next to 登録済み toggles this. */
export function isNotifyOn(handle: string): boolean { return getNotifyPref()[handle] !== false; }
export function setNotifyOn(handle: string, on: boolean) {
  write(NOTIFY_PREF_KEY, { ...getNotifyPref(), [handle]: on });
}

// ---- watch later ordering (manual sort) ----
export function setWatchLaterOrder(ids: number[]) { write(K.watchLater, ids); }
export function moveWatchLater(videoId: number, dir: -1 | 1) {
  const cur = getWatchLater();
  const i = cur.indexOf(videoId);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= cur.length) return;
  [cur[i], cur[j]] = [cur[j], cur[i]];
  write(K.watchLater, cur);
}
