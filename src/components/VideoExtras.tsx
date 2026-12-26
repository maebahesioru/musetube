"use client";
import { useState } from "react";
import Link from "next/link";

export type VideoCardData2 = { id: number; atSec: number; title: string; url: string; targetVideoId: number | null };
export type VideoQuizData = { id: number; atSec: number; question: string; choices: string[]; answerIndex: number };

function fmt(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Info cards + quizzes attached to a video (set by the uploader via API/MCP). */
export default function VideoExtras({ videoId, cards, quizzes }: { videoId: number; cards: VideoCardData2[]; quizzes: VideoQuizData[] }) {
  const [picked, setPicked] = useState<Record<number, number>>({});
  if (!cards.length && !quizzes.length) return null;
  return (
    <div className="mt-4 space-y-4">
      {cards.length > 0 && (
        <section className="rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10" data-testid="video-cards">
          <h2 className="text-sm font-bold">カード</h2>
          <ul className="mt-2 space-y-1.5">
            {cards.map((c) => (
              <li key={c.id} className="flex items-center gap-2 text-sm">
                <Link href={`/watch/${videoId}?t=${Math.floor(c.atSec)}`} className="rounded bg-neutral-800 px-1.5 py-0.5 font-mono text-xs text-blue-300 hover:bg-neutral-700">{fmt(c.atSec)}</Link>
                {c.targetVideoId ? (
                  <Link href={`/watch/${c.targetVideoId}`} className="text-blue-400 underline underline-offset-2 hover:text-blue-300">{c.title}</Link>
                ) : c.url ? (
                  <a href={c.url} target="_blank" rel="noreferrer" className="text-blue-400 underline underline-offset-2 hover:text-blue-300">{c.title}</a>
                ) : (
                  <span>{c.title}</span>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
      {quizzes.map((q) => {
        const sel = picked[q.id];
        const answered = sel !== undefined;
        return (
          <section key={q.id} className="rounded-xl bg-neutral-900 p-4 ring-1 ring-white/10" data-testid={`video-quiz-${q.id}`}>
            <h2 className="text-sm font-bold">クイズ <span className="ml-1 font-mono text-xs font-normal text-neutral-400">{fmt(q.atSec)}</span></h2>
            <p className="mt-1.5 text-sm">{q.question}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {q.choices.map((choice, i) => {
                const isAnswer = i === q.answerIndex;
                const cls = !answered
                  ? "bg-neutral-800 hover:bg-neutral-700"
                  : isAnswer
                    ? "bg-emerald-700 text-white"
                    : sel === i
                      ? "bg-rose-800 text-white"
                      : "bg-neutral-800 opacity-60";
                return (
                  <button key={i} type="button" disabled={answered}
                    onClick={() => setPicked((p) => ({ ...p, [q.id]: i }))}
                    className={`rounded-full px-3.5 py-1.5 text-sm font-medium transition ${cls}`}>
                    {choice}
                  </button>
                );
              })}
            </div>
            {answered && (
              <p className="mt-2 text-sm font-semibold" data-testid={`quiz-result-${q.id}`}>
                {sel === q.answerIndex ? "正解！" : `不正解。正解は「${q.choices[q.answerIndex]}」です。`}
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
