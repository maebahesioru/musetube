import { cookies } from "next/headers";
import { isLang, type Lang } from "./i18n";

/** Language for server components, from the mt_lang cookie (default ja). */
export async function getLang(): Promise<Lang> {
  const v = (await cookies()).get("mt_lang")?.value;
  return isLang(v) ? v : "ja";
}
