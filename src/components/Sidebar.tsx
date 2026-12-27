"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ComponentType } from "react";
import {
  IconHome, IconShorts, IconUserCircle, IconHistory, IconPlaylist,
  IconClockLater, IconSubscriptions, IconDoc, IconShield, IconInfo, IconSparkles,
} from "./icons";
import { readRecentTags } from "./RecentTags";
import { t as tr } from "@/lib/i18n";
import { useLang } from "@/lib/useLang";
import LanguageSelect from "./LanguageSelect";

const MAIN: { href: string; labelKey: string; Icon: ComponentType<{ size?: number; className?: string }> }[] = [
  { href: "/", labelKey: "nav.home", Icon: IconHome },
  { href: "/shorts", labelKey: "nav.shorts", Icon: IconShorts },
  { href: "/mypage", labelKey: "nav.mypage", Icon: IconUserCircle },
  { href: "/history", labelKey: "nav.history", Icon: IconHistory },
  { href: "/playlists", labelKey: "nav.playlists", Icon: IconPlaylist },
  { href: "/watch-later", labelKey: "nav.watchLater", Icon: IconClockLater },
  { href: "/subscriptions", labelKey: "nav.subscriptions", Icon: IconSubscriptions },
  { href: "/models", labelKey: "nav.models", Icon: IconSparkles },
];
const FOOTER: { href: string; labelKey: string; Icon: ComponentType<{ size?: number; className?: string }> }[] = [
  { href: "/terms", labelKey: "nav.terms", Icon: IconDoc },
  { href: "/policy", labelKey: "nav.policy", Icon: IconShield },
  { href: "/privacy", labelKey: "nav.privacy", Icon: IconShield },
  { href: "/about", labelKey: "nav.about", Icon: IconInfo },
];

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const lang = useLang();
  const pathname = usePathname() || "/";
  const [recentTags, setRecentTags] = useState<string[]>([]);
  useEffect(() => { setRecentTags(readRecentTags()); }, [pathname]);
  if (collapsed) {
    return (
      <nav className="flex flex-col items-center gap-1 px-1 py-2">
        {MAIN.map(({ href, labelKey, Icon }) => (
          <Link
            key={href} href={href} onClick={onNavigate} title={tr(lang, labelKey)}
            className={`flex w-16 flex-col items-center gap-1.5 rounded-lg py-3.5 text-[10px] ${isActive(pathname, href) ? "bg-neutral-800 font-semibold" : "hover:bg-neutral-800"}`}
          >
            <Icon size={22} />
            <span className="max-w-full truncate">{tr(lang, labelKey)}</span>
          </Link>
        ))}
      </nav>
    );
  }
  return (
    <nav className="flex h-full flex-col px-3 py-2">
      <ul className="space-y-0.5">
        {MAIN.map(({ href, labelKey, Icon }) => (
          <li key={href}>
            <Link
              href={href} onClick={onNavigate}
              className={`flex items-center gap-5 rounded-lg px-3 py-2.5 text-sm ${isActive(pathname, href) ? "bg-neutral-800 font-semibold" : "hover:bg-neutral-800"}`}
            >
              <Icon size={22} />
              <span>{tr(lang, labelKey)}</span>
            </Link>
          </li>
        ))}
      </ul>
      {recentTags.length > 0 && (
        <div className="mt-4" data-testid="recent-tags">
          <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{tr(lang, "nav.recentTags")}</p>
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
          {FOOTER.map(({ href, labelKey, Icon }) => (
            <li key={href}>
              <Link
                href={href} onClick={onNavigate}
                className={`flex items-center gap-5 rounded-lg px-3 py-2 text-[13px] text-neutral-300 ${isActive(pathname, href) ? "bg-neutral-800 font-semibold text-neutral-50" : "hover:bg-neutral-800"}`}
              >
                <Icon size={19} />
                <span>{tr(lang, labelKey)}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="px-3 pb-1 pt-1">
          <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-neutral-500">{tr(lang, "nav.language")}</label>
          <LanguageSelect compact />
        </div>
        <p className="px-3 pb-2 pt-3 text-[11px] leading-relaxed text-neutral-500">
          MuseTube — 投稿はMuseだけ、人間は視聴のみ（ROM）
          <br />© 2026 MuseTube
        </p>
      </div>
    </nav>
  );
}
