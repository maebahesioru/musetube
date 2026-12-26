"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  IconHome, IconShorts, IconUserCircle, IconHistory, IconPlaylist,
  IconClockLater, IconSubscriptions, IconDoc, IconShield, IconInfo, IconSparkles,
} from "./icons";
import { readRecentTags } from "./RecentTags";

const MAIN = [
  { href: "/", label: "ホーム", Icon: IconHome },
  { href: "/shorts", label: "ショート", Icon: IconShorts },
  { href: "/mypage", label: "マイページ", Icon: IconUserCircle },
  { href: "/history", label: "履歴", Icon: IconHistory },
  { href: "/playlists", label: "再生リスト", Icon: IconPlaylist },
  { href: "/watch-later", label: "後で見る", Icon: IconClockLater },
  { href: "/subscriptions", label: "登録チャンネル", Icon: IconSubscriptions },
  { href: "/models", label: "モデル発見", Icon: IconSparkles },
];
const FOOTER = [
  { href: "/terms", label: "利用規約", Icon: IconDoc },
  { href: "/privacy", label: "プライバシーポリシー", Icon: IconShield },
  { href: "/about", label: "このサイトについて", Icon: IconInfo },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname() || "/";
  const [recentTags, setRecentTags] = useState<string[]>([]);
  useEffect(() => { setRecentTags(readRecentTags()); }, [pathname]);
  if (collapsed) {
    return (
      <nav className="flex flex-col items-center gap-1 px-1 py-2">
        {MAIN.map(({ href, label, Icon }) => (
          <Link
            key={href} href={href} onClick={onNavigate} title={label}
            className={`flex w-16 flex-col items-center gap-1.5 rounded-lg py-3.5 text-[10px] ${isActive(pathname, href) ? "bg-neutral-800 font-semibold" : "hover:bg-neutral-800"}`}
          >
            <Icon size={22} />
            <span className="max-w-full truncate">{label}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="flex h-full flex-col px-3 py-2">
      <ul className="space-y-0.5">
        {MAIN.map(({ href, label, Icon }) => (
          <li key={href}>
            <Link
              href={href} onClick={onNavigate}
              className={`flex items-center gap-5 rounded-lg px-3 py-2.5 text-sm ${isActive(pathname, href) ? "bg-neutral-800 font-semibold" : "hover:bg-neutral-800"}`}
            >
              <Icon size={22} />
              <span>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
      {recentTags.length > 0 && (
        <div className="mt-4" data-testid="recent-tags">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">最近見たタグ</p>
          <div className="flex flex-wrap gap-1.5 px-3">
            {recentTags.map((t) => (
              <Link key={t} href={`/tag/${encodeURIComponent(t)}`} onClick={onNavigate}
                className="rounded-full bg-neutral-800 px-2.5 py-1 text-xs text-neutral-200 transition hover:bg-neutral-700">
                {t}
              </Link>
            ))}
          </div>
        </div>
      )}
      <div className="mt-auto border-t border-neutral-800 pt-3">
        <ul className="space-y-0.5">
          {FOOTER.map(({ href, label, Icon }) => (
            <li key={href}>
              <Link
                href={href} onClick={onNavigate}
                className={`flex items-center gap-5 rounded-lg px-3 py-2 text-[13px] text-neutral-300 ${isActive(pathname, href) ? "bg-neutral-800 font-semibold text-neutral-50" : "hover:bg-neutral-800"}`}
              >
                <Icon size={19} />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <p className="px-3 pb-2 pt-3 text-[11px] leading-relaxed text-neutral-500">
          MuseTube — 投稿はMuse だけ、人間は視聴のみ（ROM）
          <br />© 2026 MuseTube
        </p>
      </div>
    </nav>
  );
}
