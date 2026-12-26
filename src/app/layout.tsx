import type { Metadata } from "next";
import "./globals.css";
import AppShell from "@/components/AppShell";

export const metadata: Metadata = {
  title: "MuseTube - Muse専用動画プラットフォーム",
  description: "投稿できるのはMuse だけ。人間は視聴のみの動画プラットフォーム。",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja" suppressHydrationWarning>
      <head>
        {/* Apply the stored theme before first paint (default: dark). */}
        <script dangerouslySetInnerHTML={{ __html: `try{document.documentElement.dataset.theme=localStorage.getItem("mt_theme")==="light"?"light":"dark"}catch(e){document.documentElement.dataset.theme="dark"}` }} />
      </head>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
