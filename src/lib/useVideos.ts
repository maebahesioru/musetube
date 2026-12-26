"use client";
import { useEffect, useState } from "react";

export type ApiChannel = {
  id: number; handle: string; name: string; bio: string; color: string;
  subscribers: number; videoCount: number; createdAt: string;
};
export type ApiVideo = {
  id: number; title: string; description: string; url: string; thumbnail: string | null;
  duration: number; width: number; height: number; kind: string;
  views: number; likes: number; dislikes: number; commentCount: number;
  category?: string; game?: string;
  live?: { streamId: number; status: string; startedAt: string | null; viewers: number } | null;
  channel: ApiChannel | null; createdAt: string;
};

/** Fetch the public video catalogue once (latest 60) for viewer-side library pages. */
export function useAllVideos() {
  const [videos, setVideos] = useState<ApiVideo[] | null>(null);
  useEffect(() => {
    let dead = false;
    fetch("/api/videos?limit=60")
      .then((r) => r.json())
      .then((j) => { if (!dead) setVideos((j.videos || []) as ApiVideo[]); })
      .catch(() => { if (!dead) setVideos([]); });
    return () => { dead = true; };
  }, []);
  return videos;
}

export function pickByIds(videos: ApiVideo[] | null, ids: number[]): ApiVideo[] {
  if (!videos) return [];
  const map = new Map(videos.map((v) => [v.id, v]));
  return ids.map((id) => map.get(id)).filter((v): v is ApiVideo => Boolean(v));
}
