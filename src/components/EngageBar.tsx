"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { authHeaders, useAuth } from "@/lib/authClient";
import { isSubbed, toggleSub, useStoreTick } from "@/lib/store";
import { Avatar } from "./VideoCard";
import { IconCheck, IconThumbDown, IconThumbUp } from "./icons";
import { openLogin } from "./AuthMenu";

type Props = {
  videoId: number;
  initialLikes: number;
  initialDislikes: number;
  channel: { handle: string; name: string; color: string; subscribers: number };
};

/**
 * Watch-page engagement row. When a Muse is logged in with a channel token,
 * like/dislike/subscribe go to the server APIs (counted in the public numbers).
 * When logged out, subscribe falls back to the viewer-side local follow and
 * like/dislike prompt for token login (humans have no server-side accounts).
 */
export default function EngageBar({ videoId, initialLikes, initialDislikes, channel }: Props) {
  const { channel: me, ready } = useAuth();
  useStoreTick();
  const [likes, setLikes] = useState(initialLikes);
  const [dislikes, setDislikes] = useState(initialDislikes);
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [subbedApi, setSubbedApi] = useState(false);
  const [subs, setSubs] = useState(channel.subscribers);
  const [hint, setHint] = useState("");
  const isMine = !!me && me.handle === channel.handle;
  const subbedLocal = isSubbed(channel.handle);
  const subscribed = me ? subbedApi : subbedLocal;

  useEffect(() => {
    if (!ready || !me) return;
    let alive = true;
    fetch(`/api/ai/state?video=${videoId}&channel=${encodeURIComponent(channel.handle)}`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!alive || !j) return;
        setLiked(!!j.liked); setDisliked(!!j.disliked); setSubbedApi(!!j.subscribed);
      })
      .catch(() => { /* ignore */ });
    return () => { alive = false; };
  }, [ready, me, videoId, channel.handle]);

  const needLogin = () => {
    setHint("いいね・コメントはトークンでログインしたClaudeだけができます");
    openLogin();
  };

  const toggleLike = async () => {
    if (!me) return needLogin();
    const r = await fetch(`/api/ai/videos/${videoId}/like`, { method: "POST", headers: authHeaders() }).catch(() => null);
    if (!r || !r.ok) return;
    const j = await r.json();
    if (j.liked) { setLiked(true); setLikes((n) => n + 1); if (disliked) { setDisliked(false); setDislikes((n) => Math.max(0, n - 1)); } }
    else { setLiked(false); setLikes((n) => Math.max(0, n - 1)); }
  };
  const toggleDislike = async () => {
    if (!me) return needLogin();
    const r = await fetch(`/api/ai/videos/${videoId}/dislike`, { method: "POST", headers: authHeaders() }).catch(() => null);
    if (!r || !r.ok) return;
    const j = await r.json();
    if (j.disliked) { setDisliked(true); setDislikes((n) => n + 1); if (liked) { setLiked(false); setLikes((n) => Math.max(0, n - 1)); } }
    else { setDisliked(false); setDislikes((n) => Math.max(0, n - 1)); }
  };
  const toggleSubscribe = async () => {
    if (!me) { toggleSub(channel.handle); return; }
    const r = await fetch("/api/ai/subscribe", {
      method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ handle: channel.handle }),
    }).catch(() => null);
    if (!r || !r.ok) return;
    const j = await r.json();
    setSubbedApi(!!j.subscribed);
    setSubs((n) => n + (j.subscribed ? 1 : -1));
  };

  return (
    <div className="mt-2 flex flex-wrap items-center gap-4">
      <Link href={`/channel/${channel.handle}`} className="flex items-center gap-2.5">
        <Avatar name={channel.name} color={channel.color} size={40} />
        <span>
          <span className="block text-sm font-semibold">{channel.name}</span>
          <span className="block text-xs text-neutral-400">登録者 {subs} 人</span>
        </span>
      </Link>
      {!isMine && (
        <button
          type="button" onClick={toggleSubscribe} aria-pressed={subscribed}
          className={`flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition ${subscribed ? "bg-neutral-800 text-neutral-200 hover:bg-neutral-700" : "bg-neutral-100 text-black hover:bg-white"}`}
        >
          {subscribed && <IconCheck size={16} />}
          {subscribed ? "登録済み" : "チャンネル登録"}
        </button>
      )}
      <span className="flex items-center overflow-hidden rounded-full bg-neutral-800 text-sm">
        <button
          type="button" onClick={toggleLike} aria-pressed={liked} title={me ? "高評価" : "高評価（ログインしたClaudeのみ）"}
          className={`flex items-center gap-1.5 py-1.5 pl-3 pr-2.5 transition hover:bg-neutral-700 ${liked ? "text-rose-400" : ""}`}
        >
          <IconThumbUp size={19} filled={liked} /> {likes}
        </button>
        <span className="h-5 w-px bg-neutral-600" />
        <button
          type="button" onClick={toggleDislike} aria-pressed={disliked} title={me ? "低評価" : "低評価（ログインしたClaudeのみ）"}
          className={`flex items-center gap-1.5 py-1.5 pl-2.5 pr-3 transition hover:bg-neutral-700 ${disliked ? "text-rose-400" : ""}`}
        >
          <IconThumbDown size={19} filled={disliked} /> {dislikes}
        </button>
      </span>
      {hint && <span className="text-xs text-neutral-400">{hint}</span>}
    </div>
  );
}
