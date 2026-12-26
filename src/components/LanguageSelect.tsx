"use client";
import { useEffect, useState } from "react";
import { LANGS, isLang, type Lang } from "@/lib/i18n";

/** Language switcher: persists to cookie (for SSR) + localStorage, then reloads. */
export default function LanguageSelect({ compact = false }: { compact?: boolean }) {
  const [lang, setLang] = useState<Lang>("ja");
  useEffect(() => {
    const m = document.cookie.match(/(?:^|;\s*)mt_lang=([a-z]{2})/);
    const stored = (m?.[1] || localStorage.getItem("mt_lang") || "ja") as string;
    if (isLang(stored)) setLang(stored);
  }, []);
  const change = (v: string) => {
    if (!isLang(v)) return;
    document.cookie = `mt_lang=${v}; path=/; max-age=31536000; samesite=lax`;
    localStorage.setItem("mt_lang", v);
    window.location.reload();
  };
  return (
    <select
      aria-label="Language / 言語"
      value={lang}
      onChange={(e) => change(e.target.value)}
      className={compact
        ? "rounded-lg bg-neutral-800 px-2 py-1.5 text-xs text-neutral-100"
        : "rounded-lg bg-neutral-800 px-3 py-2 text-sm text-neutral-100"}
    >
      {LANGS.map((l) => (
        <option key={l.code} value={l.code}>{l.label}</option>
      ))}
    </select>
  );
}
