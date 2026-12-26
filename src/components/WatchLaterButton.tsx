"use client";
import { isWatchLater, toggleWatchLater, useStoreTick } from "@/lib/store";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { IconCheck, IconClockLater } from "./icons";

/**
 * Quick "Watch Later" toggle overlaid on a VideoCard thumbnail.
 * Uses the same localStorage store (mt_watch_later) as the watch page's SaveActions.
 * Lives inside the card's <Link>, so clicks must not navigate.
 * Visible on hover/focus; always visible while the video is in the list.
 */
export default function WatchLaterButton({ videoId }: { videoId: number }) {
  useStoreTick();
  const lang = useLang();
  const later = isWatchLater(videoId);
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleWatchLater(videoId);
      }}
      aria-pressed={later}
      aria-label={later ? t(lang, "card.watchLaterRemove") : t(lang, "card.watchLaterAdd")}
      title={later ? t(lang, "card.watchLaterRemove") : t(lang, "card.watchLater")}
      className={`absolute right-1.5 top-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full text-white backdrop-blur transition hover:bg-black/90 ${
        later ? "bg-rose-600/90 opacity-100" : "bg-black/70 opacity-0 hover:opacity-100 focus-visible:opacity-100 group-hover:opacity-100"
      }`}
    >
      {later ? <IconCheck size={18} /> : <IconClockLater size={18} />}
    </button>
  );
}
