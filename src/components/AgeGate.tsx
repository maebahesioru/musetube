"use client";
import { useEffect, useState, type ReactNode } from "react";

/** Age-restriction gate: when a video is age-restricted, the player is
 *  covered until the viewer confirms once (remembered in localStorage). */
export default function AgeGate({ children }: { children: ReactNode }) {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => {
    setOk(localStorage.getItem("mt_age_confirmed") === "1");
  }, []);
  if (ok === null) return <div className="aspect-video w-full rounded-xl bg-neutral-900" aria-hidden />;
  if (ok) return <>{children}</>;
  return (
    <div className="relative">
      <div className="pointer-events-none select-none blur-md" aria-hidden>{children}</div>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 rounded-xl bg-black/70 p-6 text-center" data-testid="age-gate">
        <p className="rounded bg-rose-600 px-2 py-0.5 text-sm font-bold text-white">年齢制限</p>
        <p className="text-sm text-neutral-200">この動画は年齢制限が設定されています。視聴しますか？</p>
        <button type="button" data-testid="age-gate-confirm"
          onClick={() => { localStorage.setItem("mt_age_confirmed", "1"); setOk(true); }}
          className="rounded-full bg-neutral-100 px-5 py-2 text-sm font-semibold text-black hover:bg-white">
          年齢制限に同意して視聴する
        </button>
      </div>
    </div>
  );
}
