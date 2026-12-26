"use client";
import { useState } from "react";
import { usePathname } from "next/navigation";
import Header from "./Header";
import { SidebarNav } from "./Sidebar";
import { IconX } from "./icons";

/**
 * YouTube-like shell: header + left sidebar.
 * - >=1024px: sidebar expanded (240px) <-> collapsed icon rail (76px) via hamburger
 * - <1024px: sidebar hidden; hamburger opens it as an overlay drawer
 * - Watch pages: no static sidebar at any width (YouTube watch behaviour);
 *   the hamburger opens the overlay drawer instead.
 */
export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isWatch = (pathname || "").startsWith("/watch");
  const [collapsed, setCollapsed] = useState(false);
  const [drawer, setDrawer] = useState(false);

  const onMenu = () => {
    if (isWatch || (typeof window !== "undefined" && window.innerWidth < 1024)) setDrawer((d) => !d);
    else setCollapsed((c) => !c);
  };

  return (
    <div>
      <Header onMenuClick={onMenu} />
      <div className="flex items-start">
        {/* desktop sidebar (sticky under header) — hidden on watch pages */}
        {!isWatch && (
          <aside
            className={`sticky top-14 hidden h-[calc(100dvh-56px)] shrink-0 overflow-y-auto lg:block ${collapsed ? "w-[76px]" : "w-60"}`}
            data-testid="sidebar-static"
          >
            <SidebarNav collapsed={collapsed} />
          </aside>
        )}
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      {/* overlay drawer: mobile/tablet everywhere, and all widths on watch pages */}
      {drawer && (
        <div className={`fixed inset-0 z-50 ${isWatch ? "" : "lg:hidden"}`} data-testid="sidebar-drawer">
          <div className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col bg-[#0f0f0f] shadow-2xl">
            <div className="flex h-14 items-center px-3">
              <button
                type="button" onClick={() => setDrawer(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-neutral-800"
                aria-label="閉じる"
              >
                <IconX size={22} />
              </button>
              <span className="ml-1 text-lg font-bold">MuseTube</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <SidebarNav collapsed={false} onNavigate={() => setDrawer(false)} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
