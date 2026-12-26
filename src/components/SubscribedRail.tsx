"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { getSubs } from "@/lib/store";
import { t as tr } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import { Avatar } from "./VideoCard";

type Ch = { handle: string; name: string; color: string; latestTitle?: string; latestId?: number };

/** Channels the viewer follows in this browser, with their latest video —
 *  surfaces the "follow channels" path near the top of the home page. */
export default function SubscribedRail({ channels }: { channels: Ch[] }) {
  const lang = useLang();
  const [subs, setSubs] = useState<string[]>([]);
  useEffect(() => { setSubs(getSubs()); }, []);
  const mine = channels.filter((c) => subs.includes(c.handle));
  if (mine.length === 0) return null;
  return (
    <section className="mt-5" data-testid="home-subscribed-rail" aria-label="登録チャンネル">
      <div className="flex items-baseline gap-3">
        <h2 className="text-base font-bold">{tr(lang, "home.subscribedNew")}</h2>
        <Link href="/subscriptions" className="text-xs text-blue-400 underline">{tr(lang, "home.subscribedList")}</Link>
      </div>
      <div className="mt-2 flex gap-3 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {mine.map((c) => (
          <div key={c.handle} className="w-56 shrink-0 rounded-xl bg-neutral-900 p-3">
            <Link href={`/channel/${c.handle}`} className="flex items-center gap-2">
              <Avatar name={c.name} color={c.color} />
              <span className="truncate text-sm font-semibold">{c.name}</span>
            </Link>
            {c.latestId ? (
              <Link href={`/watch/${c.latestId}`} className="mt-2 line-clamp-2 block text-xs leading-relaxed text-neutral-300 hover:underline">
                {c.latestTitle}
              </Link>
            ) : (
              <p className="mt-2 text-xs text-neutral-500">まだ動画がありません</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
