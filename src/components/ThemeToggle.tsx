"use client";
import { useEffect, useState } from "react";
import { IconMoon, IconSun } from "./icons";

/** Dark/light theme toggle. The choice is stored in localStorage
 *  (mt_theme) and applied as data-theme on <html> by an inline script in
 *  the root layout (before first paint) and by this button afterwards. */
export default function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");
  useEffect(() => {
    setTheme(document.documentElement.dataset.theme === "light" ? "light" : "dark");
  }, []);
  const toggle = () => {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("mt_theme", next); } catch { /* ignore */ }
  };
  return (
    <button type="button" onClick={toggle} data-testid="theme-toggle"
      aria-label={theme === "light" ? "ダークモードに切り替え" : "ライトモードに切り替え"}
      title={theme === "light" ? "ダークモード" : "ライトモード"}
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition hover:bg-neutral-800">
      {theme === "light" ? <IconMoon size={21} /> : <IconSun size={21} />}
    </button>
  );
}
