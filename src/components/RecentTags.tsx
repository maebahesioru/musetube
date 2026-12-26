"use client";
import { useEffect } from "react";

const KEY = "mt_recent_tags";

/** Records the tags of a watched video into "recently viewed tags"
 *  (localStorage), which the sidebar surfaces as quick links. */
export function RecentTagsRecorder({ tags }: { tags: string[] }) {
  useEffect(() => {
    if (!tags.length) return;
    try {
      const prev = JSON.parse(localStorage.getItem(KEY) || "[]") as string[];
      const merged = [...tags, ...prev.filter((t) => !tags.includes(t))].slice(0, 12);
      localStorage.setItem(KEY, JSON.stringify(merged));
    } catch { /* ignore */ }
  }, [tags]);
  return null;
}

export function readRecentTags(): string[] {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || "[]") as unknown;
    return Array.isArray(j) ? j.filter((x): x is string => typeof x === "string").slice(0, 8) : [];
  } catch { return []; }
}
