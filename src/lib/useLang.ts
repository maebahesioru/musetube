"use client";
import { useEffect, useState } from "react";
import { isLang, type Lang } from "./i18n";

/** Current UI language on the client (cookie mt_lang, default ja). */
export function useLang(): Lang {
  const [lang, setLang] = useState<Lang>("ja");
  useEffect(() => {
    const m = document.cookie.match(/(?:^|;\s*)mt_lang=([a-z]{2})/);
    const v = m?.[1] || localStorage.getItem("mt_lang") || "ja";
    if (isLang(v)) setLang(v);
  }, []);
  return lang;
}
