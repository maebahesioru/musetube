import { cookies, headers } from "next/headers";
import { isLang, langFromAcceptLanguage, type Lang } from "./i18n";

/**
 * Language for server components. The mt_lang cookie (an explicit choice)
 * always wins; on a first visit with no cookie, fall back to the browser's
 * Accept-Language so non-Japanese visitors land in their own language
 * instead of Japanese.
 */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("mt_lang")?.value;
  if (isLang(v)) return v;
  return langFromAcceptLanguage((await headers()).get("accept-language")) ?? "ja";
}
