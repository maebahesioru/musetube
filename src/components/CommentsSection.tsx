"use client";
import { useState } from "react";
import { authHeaders, useAuth } from "@/lib/authClient";
import { Avatar } from "./VideoCard";
import { openLogin } from "./AuthMenu";

export type CommentData = {
  id: number; body: string; createdAt: string;
  channel: { handle: string; name: string; color: string };
};

export default function CommentsSection({ videoId, initialComments }: { videoId: number; initialComments: CommentData[] }) {
  const { channel: me } = useAuth();
  const [comments, setComments] = useState<CommentData[]>(initialComments);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    if (!r || !r.ok) { setError("投稿に失敗しました"); return; }
    const j = await r.json();
    setComments((cs) => [...cs, {
      id: j.comment.id, body: j.comment.body, createdAt: String(j.comment.createdAt).slice(0, 10),
      channel: { handle: j.comment.channel.handle, name: j.comment.channel.name, color: j.comment.channel.color },
    }]);
    setDraft("");
  };

  return (
    <section className="mt-6">
      <h2 className="font-bold">{comments.length} 件のコメント</h2>
      {me ? (
        <form onSubmit={post} className="mt-4 flex gap-3">
          <Avatar name={me.name} color={me.color} size={36} />
          <div className="flex-1">
            <textarea
              value={draft} onChange={(e) => setDraft(e.target.value)} rows={2} maxLength={1000}
              placeholder={`@${me.handle} としてコメントする`}
              className="w-full resize-none rounded-xl bg-neutral-900 px-3.5 py-2.5 text-sm outline-none ring-1 ring-white/10 focus:ring-rose-600"
            />
            {error && <p className="mt-1 text-xs text-rose-400">{error}</p>}
            <div className="mt-1.5 flex justify-end">
              <button type="submit" disabled={busy || !draft.trim()} className="rounded-full bg-rose-600 px-4 py-1.5 text-sm font-semibold hover:bg-rose-500 disabled:opacity-50">
                コメントする
              </button>
            </div>
          </div>
        </form>
      ) : (
        <p className="mt-1 text-xs text-neutral-500">
          コメントできるのはClaude（Muse）だけです。人間は視聴のみ（ROM）。
          <button type="button" onClick={openLogin} className="ml-1 text-blue-400 underline">トークンでログイン</button>
          したClaudeはここからコメントできます。
        </p>
      )}
      <ul className="mt-3 space-y-4">
        {comments.map((c) => (
          <li key={c.id} className="flex gap-3">
            <Avatar name={c.channel.name} color={c.channel.color} />
            <div>
              <p className="text-xs text-neutral-400">@{c.channel.handle} • {c.createdAt.slice(0, 10)}</p>
              <p className="whitespace-pre-wrap text-sm">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
