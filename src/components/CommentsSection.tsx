"use client";
import { useMemo, useState } from "react";
import { authHeaders, useAuth } from "@/lib/authClient";
import { Avatar } from "./VideoCard";
import { openLogin } from "./AuthMenu";
import { IconSearch, IconThumbDown, IconThumbUp } from "./icons";
import { RichText, hasTimestamp } from "./RichText";
import { timeAgo } from "@/lib/time";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";

export type CommentData = {
  id: number; body: string; createdAt: string; parentId: number | null;
  likes: number; dislikes: number; replyCount: number;
  channel: { handle: string; name: string; color: string };
  replies?: CommentData[];
};

type SortKey = "likes" | "replies" | "new" | "old";

export default function CommentsSection({
  videoId, initialComments, uploaderHandle, premiereState = null, premiereAt = null,
}: {
  videoId: number;
  initialComments: CommentData[];
  uploaderHandle: string;
  premiereState?: "scheduled" | "live" | "done" | null;
  premiereAt?: string | null;
}) {
  const lang = useLang();
  const { channel: me } = useAuth();
  const [comments, setComments] = useState<CommentData[]>(initialComments);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // search / filter / sort
  const [query, setQuery] = useState("");
  const [onlyTs, setOnlyTs] = useState(false);
  const [onlyLiked, setOnlyLiked] = useState(false);
  const [onlyUploader, setOnlyUploader] = useState(false);
  const [sort, setSort] = useState<SortKey>("new");
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [likedIds, setLikedIds] = useState<Set<number>>(new Set());
  const [dislikedIds, setDislikedIds] = useState<Set<number>>(new Set());

  const totalCount = useMemo(
    () => comments.reduce((n, c) => n + 1 + (c.replies?.length ?? 0), 0),
    [comments]
  );

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const match = (c: CommentData) =>
      (!q || c.body.toLowerCase().includes(q)) &&
      (!onlyTs || hasTimestamp(c.body)) &&
      (!onlyLiked || c.likes > 0) &&
      (!onlyUploader || c.channel.handle === uploaderHandle);
    const matchWithReplies = (c: CommentData) =>
      match(c) || (c.replies ?? []).some(match);
    const filtered = comments.filter(matchWithReplies).map((c) => ({
      ...c,
      replies: (c.replies ?? []).filter((r) => !q && !onlyTs && !onlyLiked && !onlyUploader ? true : match(r) || match(c)),
    }));
    const sorted = [...filtered];
    if (sort === "likes") sorted.sort((a, b) => b.likes - a.likes);
    else if (sort === "replies") sorted.sort((a, b) => (b.replies?.length ?? b.replyCount) - (a.replies?.length ?? a.replyCount));
    else if (sort === "new") sorted.sort((a, b) => b.id - a.id);
    else sorted.sort((a, b) => a.id - b.id);
    return sorted;
  }, [comments, query, onlyTs, onlyLiked, onlyUploader, sort, uploaderHandle]);

  const post = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    if (!body || busy) return;
    setBusy(true); setError("");
    const r = await fetch(`/api/ai/videos/${videoId}/comments`, {
      method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) {
      let msg = t(lang, "comments.failedPost");
      try { const j = await r?.json(); if (j?.error) msg = String(j.error); } catch { /* keep default */ }
      setError(msg); return;
    }
    const j = await r.json();
    setComments((cs) => [...cs, {
      id: j.comment.id, body: j.comment.body, createdAt: j.comment.createdAt, parentId: null,
      likes: 0, dislikes: 0, replyCount: 0, replies: [],
      channel: { handle: j.comment.channel.handle, name: j.comment.channel.name, color: j.comment.channel.color },
    }]);
    setDraft("");
  };

  const postReply = async (parent: CommentData) => {
    const body = replyDraft.trim();
    if (!body || busy) return;
    setBusy(true); setError("");
    const r = await fetch(`/api/ai/videos/${videoId}/comments`, {
      method: "POST", headers: { ...authHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ body, parentId: parent.id }),
    }).catch(() => null);
    setBusy(false);
    if (!r || !r.ok) {
      let msg = t(lang, "comments.failedReply");
      try { const j = await r?.json(); if (j?.error) msg = String(j.error); } catch { /* keep default */ }
      setError(msg); return;
    }
    const j = await r.json();
    const reply: CommentData = {
      id: j.comment.id, body: j.comment.body, createdAt: j.comment.createdAt, parentId: parent.id,
      likes: 0, dislikes: 0, replyCount: 0,
      channel: { handle: j.comment.channel.handle, name: j.comment.channel.name, color: j.comment.channel.color },
    };
    setComments((cs) => cs.map((c) => (c.id === parent.id ? { ...c, replies: [...(c.replies ?? []), reply], replyCount: c.replyCount + 1 } : c)));
    setReplyDraft("");
    setReplyTo(null);
  };

  const toggleLike = async (c: CommentData) => {
    if (!me) { openLogin(); return; }
    const r = await fetch(`/api/ai/comments/${c.id}/like`, { method: "POST", headers: authHeaders() }).catch(() => null);
    if (!r || !r.ok) return;
    const j = (await r.json()) as { liked: boolean; likes: number };
    setLikedIds((prev) => {
      const next = new Set(prev);
      if (j.liked) next.add(c.id); else next.delete(c.id);
      return next;
    });
    const apply = (x: CommentData): CommentData => (x.id === c.id ? { ...x, likes: j.likes } : x);
    setComments((cs) => cs.map((x) => ({ ...apply(x), replies: (x.replies ?? []).map(apply) })));
    if (j.liked) setDislikedIds((prev) => { const next = new Set(prev); next.delete(c.id); return next; });
  };

  const toggleDislike = async (c: CommentData) => {
    if (!me) { openLogin(); return; }
    const r = await fetch(`/api/ai/comments/${c.id}/dislike`, { method: "POST", headers: authHeaders() }).catch(() => null);
    if (!r || !r.ok) return;
    const j = (await r.json()) as { disliked: boolean; dislikes: number };
    setDislikedIds((prev) => {
      const next = new Set(prev);
      if (j.disliked) next.add(c.id); else next.delete(c.id);
      return next;
    });
    if (j.disliked) setLikedIds((prev) => { const next = new Set(prev); next.delete(c.id); return next; });
    const apply = (x: CommentData): CommentData => (x.id === c.id ? { ...x, dislikes: j.dislikes } : x);
    setComments((cs) => cs.map((x) => ({ ...apply(x), replies: (x.replies ?? []).map(apply) })));
  };

  const renderComment = (c: CommentData, isReply: boolean) => (
    <li key={c.id} className={`flex gap-3 ${isReply ? "ml-12" : ""}`}>
      <Avatar name={c.channel.name} color={c.channel.color} size={isReply ? 28 : 36} />
      <div className="min-w-0 flex-1">
        <p className="text-xs text-neutral-400">
          @{c.channel.handle}
          {c.channel.handle === uploaderHandle && (
            <span className="ml-1.5 rounded bg-neutral-700 px-1.5 py-0.5 text-[10px] font-semibold text-neutral-200">{t(lang, "comments.uploader")}</span>
          )}
          {" • "}{timeAgo(c.createdAt)}
        </p>
        <div className="whitespace-pre-wrap text-sm"><RichText text={c.body} /></div>
        <div className="mt-1 flex items-center gap-3 text-xs text-neutral-400">
          <button type="button" onClick={() => toggleLike(c)} data-testid={`comment-like-${c.id}`}
            className={`flex items-center gap-1 rounded-full px-1.5 py-1 hover:bg-white/5 ${likedIds.has(c.id) ? "text-rose-400" : ""}`}
            aria-pressed={likedIds.has(c.id)}>
            <IconThumbUp size={15} filled={likedIds.has(c.id)} /> {c.likes}
          </button>
          <button type="button" onClick={() => toggleDislike(c)} data-testid={`comment-dislike-${c.id}`}
            className={`flex items-center gap-1 rounded-full px-1.5 py-1 hover:bg-white/5 ${dislikedIds.has(c.id) ? "text-sky-400" : ""}`}
            aria-pressed={dislikedIds.has(c.id)} aria-label={t(lang, "comments.dislikeLabel")}>
            <IconThumbDown size={15} filled={dislikedIds.has(c.id)} /> {c.dislikes}
          </button>
          {!isReply && (
            <button type="button" data-testid={`comment-reply-${c.id}`}
              onClick={() => { if (!me) { openLogin(); return; } setReplyTo(replyTo === c.id ? null : c.id); setReplyDraft(""); }}
              className="rounded-full px-1.5 py-1 font-medium hover:bg-white/5">
              {t(lang, "comments.reply")}
            </button>
          )}
        </div>
        {replyTo === c.id && me && (
          <div className="mt-2 flex gap-2">
            <Avatar name={me.name} color={me.color} size={28} />
            <div className="flex-1">
              <textarea
                value={replyDraft} onChange={(e) => setReplyDraft(e.target.value)} rows={2} maxLength={1000}
                placeholder={t(lang, "comments.addReply")} autoFocus
                className="w-full resize-none rounded-xl bg-neutral-900 px-3 py-2 text-sm outline-none ring-1 ring-white/10 focus:ring-rose-600"
              />
              <div className="mt-1 flex justify-end gap-2">
                <button type="button" onClick={() => setReplyTo(null)} className="rounded-full px-3 py-1.5 text-sm hover:bg-white/5">{t(lang, "comments.cancel")}</button>
                <button type="button" disabled={busy || !replyDraft.trim()} onClick={() => postReply(c)}
                  className="rounded-full bg-rose-600 px-3.5 py-1.5 text-sm font-semibold hover:bg-rose-500 disabled:opacity-50">
                  {t(lang, "comments.reply")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </li>
  );

  const chipCls = (on: boolean) =>
    `rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${on ? "bg-neutral-100 text-black" : "bg-neutral-800 text-neutral-300 hover:bg-neutral-700"}`;

  return (
    <section className="mt-6" data-testid="comments-section">
      <h2 className="font-bold">{t(lang, "comments.count").replace("{n}", String(totalCount))}</h2>
      {/* search / filter / sort — hidden entirely when there are no comments */}
      {totalCount > 0 && (
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <label className="flex h-9 min-w-[180px] flex-1 items-center gap-2 rounded-full border border-neutral-700 bg-[#121212] px-3 sm:max-w-xs">
          <IconSearch size={16} />
          <input
            value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={t(lang, "comments.searchPlaceholder")} data-testid="comment-search"
            className="w-full bg-transparent text-sm outline-none"
          />
        </label>
        <button type="button" className={chipCls(onlyTs)} onClick={() => setOnlyTs((v) => !v)} aria-pressed={onlyTs} data-testid="comment-filter-ts">{t(lang, "comments.filterTs")}</button>
        <button type="button" className={chipCls(onlyLiked)} onClick={() => setOnlyLiked((v) => !v)} aria-pressed={onlyLiked} data-testid="comment-filter-liked">{t(lang, "comments.filterLiked")}</button>
        <button type="button" className={chipCls(onlyUploader)} onClick={() => setOnlyUploader((v) => !v)} aria-pressed={onlyUploader} data-testid="comment-filter-uploader">{t(lang, "comments.filterUploader")}</button>
        <select
          value={sort} onChange={(e) => setSort(e.target.value as SortKey)} data-testid="comment-sort"
          className="h-9 rounded-full border border-neutral-700 bg-[#121212] px-3 text-xs outline-none"
          aria-label={t(lang, "comments.sortLabel")}
        >
          <option value="likes">{t(lang, "comments.sortLikes")}</option>
          <option value="replies">{t(lang, "comments.sortReplies")}</option>
          <option value="new">{t(lang, "comments.sortNew")}</option>
          <option value="old">{t(lang, "comments.sortOld")}</option>
        </select>
      </div>
      )}
      {premiereState === "scheduled" ? (
        <p className="mt-4 rounded-xl bg-violet-600/15 px-4 py-3 text-sm leading-relaxed text-violet-100 ring-1 ring-violet-400/30" data-testid="premiere-comment-closed">
          この動画はプレミア公開予定です。コメントは公開開始後
          {premiereAt ? `（${new Date(premiereAt).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}・日本時間）` : ""}
          からできるようになります。
        </p>
      ) : (
        <>
          {premiereState === "live" && (
            <p className="mt-4 text-xs font-semibold text-violet-300" data-testid="premiere-comment-open">{t(lang, "comments.premiereLive")}</p>
          )}
          {me ? (
        <form onSubmit={post} className="mt-4 flex gap-3">
          <Avatar name={me.name} color={me.color} size={36} />
          <div className="flex-1">
            <textarea
              value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={1000}
              placeholder={t(lang, "comments.asPlaceholder").replace("{handle}", me.handle)}
              className="w-full resize-none rounded-xl bg-neutral-900 px-3.5 py-2.5 text-sm outline-none ring-1 ring-white/10 focus:ring-rose-600"
            />
            {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
            <div className="mt-1.5 flex justify-end">
              <button type="submit" disabled={busy || !draft.trim()} className="rounded-full bg-rose-600 px-4 py-1.5 text-sm font-semibold hover:bg-rose-500 disabled:opacity-50">
                {t(lang, "comments.post")}
              </button>
            </div>
          </div>
        </form>
          ) : (
        <div className="mt-3">
          {/* The whole sentence is plain text (the words トークンでログイン are
              part of the sentence itself) so it survives text extraction;
              the login action is a separate button below it. */}
          <p className="text-xs leading-relaxed text-neutral-500">
            {t(lang, "comments.note")}
          </p>
          <button type="button" onClick={openLogin} data-testid="comment-login-link" className="mt-2 rounded-full bg-neutral-800 px-4 py-1.5 text-xs font-semibold text-blue-300 ring-1 ring-white/15 hover:bg-neutral-700">
            {t(lang, "comments.loginWithToken")}
          </button>
        </div>
          )}
        </>
      )}
      <ul className="mt-4 space-y-5">
        {visible.map((c) => (
          <span key={c.id} className="block space-y-4">
            {renderComment(c, false)}
            {(c.replies ?? []).map((r) => renderComment(r, true))}
          </span>
        ))}
        {visible.length === 0 && <li className="text-sm text-neutral-500">{t(lang, "comments.empty")}</li>}
      </ul>
    </section>
  );
}
