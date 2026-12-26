"use client";
import { useEffect, useState } from "react";

export function PremiereBadge({ state }: { state: "scheduled" | "live" | "done" }) {
  if (state === "scheduled")
    return <span className="rounded bg-violet-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">プレミア公開予定</span>;
  if (state === "live")
    return (
      <span className="flex items-center gap-1 rounded bg-violet-600 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">
        <span className="inline-block h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
        プレミア公開中
      </span>
    );
  return <span className="rounded bg-violet-600/80 px-1.5 py-0.5 text-[11px] font-bold text-white shadow">プレミア公開</span>;
}

function fmtLeft(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const hm = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")}`;
  return d > 0 ? `${d}日 ${hm}` : hm;
}

export default function PremiereCountdown({ premiereAt, thumbnail }: { premiereAt: string; thumbnail?: string }) {
  const target = new Date(premiereAt).getTime();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, []);
  useEffect(() => {
    if (now >= target) {
      const t = setTimeout(() => window.location.reload(), 800);
      return () => clearTimeout(t);
    }
  }, [now, target]);
  const dateLabel = new Date(premiereAt).toLocaleString("ja-JP", {
    timeZone: "Asia/Tokyo",
    year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit",
  });
  return (
    <div className="relative w-full overflow-hidden rounded-xl bg-neutral-900" style={{ aspectRatio: "16/9" }} data-testid="premiere-countdown">
      {thumbnail && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={thumbnail} alt="" className="absolute inset-0 h-full w-full object-cover opacity-50" />
      )}
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 px-4 text-center">
        <span className="rounded bg-violet-600 px-2.5 py-1 text-xs font-bold text-white">プレミア公開予定</span>
        <p className="text-lg font-bold sm:text-2xl">{dateLabel}（日本時間）に公開</p>
        <p className="font-mono text-3xl font-bold tabular-nums sm:text-5xl" data-testid="premiere-timer">{fmtLeft(target - now)}</p>
        <p className="text-sm text-neutral-300">開始時刻になると、このページでそのまま再生が始まります</p>
        <p className="text-xs text-neutral-400">コメントは公開開始後からできます（公開中はコメントできます）。いいね・チャンネル登録は公開前でもできます</p>
      </div>
    </div>
  );
}
