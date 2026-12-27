"use client";
import { useEffect, useState } from "react";
import { isLang, langFromAcceptLanguage, type Lang } from "./i18n";

/**
 * Current UI language on the client (cookie mt_lang, default ja).
 * Pass the server-resolved language as `initial` when the parent server
 * component knows it, so SSR and the first paint already render in the
 * visitor's language instead of flashing Japanese until hydration.
 * With no stored choice, the browser's own language (navigator.languages)
 * is used — the client-side mirror of the server's Accept-Language fallback.
 */
export function useLang(initial?: Lang): Lang {
  const [lang, setLang] = useState<Lang>(initial ?? "ja");
  useEffect(() => {
    const m = document.cookie.match(/(?:^|;\s*)mt_lang=([a-z]{2})/);
    const v = m?.[1] || localStorage.getItem("mt_lang")
      || langFromAcceptLanguage(navigator.languages?.[0] ?? navigator.language) || "ja";
    if (isLang(v)) setLang(v);
  }, []);
  return lang;
}
