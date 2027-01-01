"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { findNavItem, menuFor } from "@/lib/nav";
import MobileNav from "@/components/MobileNav";
import { homeFor } from "@/lib/modules";

// a new name, so a menu remembered from the old ten sections does not leave the six all open
const STORAGE_KEY = "charlie-menu-collapsed-v2";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`transition-transform shrink-0 ${open ? "rotate-90" : ""}`}
    >
      <polyline points="9 6 15 12 9 18" />
    </svg>
  );
}

function SecIcon({ children }: { children: ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 opacity-90" aria-hidden="true">
      {children}
    </svg>
  );
}

// One small icon per menu item so it can be scanned by shape, not just by reading every label.
const SECTION_ICON: Record<string, ReactNode> = {
  today: <SecIcon><path d="M3 11l9-8 9 8" /><path d="M5 10v10h14V10" /></SecIcon>,
  animals: <SecIcon><path d="M4 8c0-2 1.5-3 3-3h10c1.5 0 3 1 3 3v6a5 5 0 01-5 5H9a5 5 0 01-5-5z" /><circle cx="9" cy="12" r="1" /><circle cx="15" cy="12" r="1" /><path d="M3 6l2 2M21 6l-2 2" /></SecIcon>,
  stock: <SecIcon><path d="M3 8l9-5 9 5v8l-9 5-9-5z" /><path d="M3 8l9 5 9-5M12 13v8" /></SecIcon>,
  money: <SecIcon><rect x="2" y="6" width="20" height="13" rx="2" /><circle cx="12" cy="12.5" r="2.5" /></SecIcon>,
  reports: <SecIcon><path d="M4 20V4M4 20h16" /><path d="M8 16v-5M13 16V8M18 16v-9" /></SecIcon>,
  settings: <SecIcon><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2" /></SecIcon>,
};

// The one sidebar rendered by both the Admin/Reports area and the Data Entry
// area, same shell everywhere. On a computer it stays fixed to the screen
// while the page scrolls (sticky, with its own scrollbar for the long menu);
// on a phone it is replaced by MobileNav.
export default function AppSidebar({ role }: { role: string }) {
  const { top, sections } = menuFor(role);
  const pathname = usePathname();

  const current = findNavItem(pathname);
  const onTop = top.some((i) => i.label === current?.item.label);
  const activeSectionKey = onTop ? null : (current?.section.key ?? null);

  // Collapsed-section keys, persisted per-browser. Defaults to Today open
  // plus whichever section contains the page you're on.
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let stored: string[] | null = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      stored = raw ? JSON.parse(raw) : null;
    } catch {
      stored = null;
    }
    const initial = stored ?? sections.map((s) => s.key).filter((k) => k !== activeSectionKey && k !== "today");
    setCollapsed(new Set(initial));
    setHydrated(true);
    // Only run once on mount -- navigating must not reset user toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle(key: string) {
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(next)));
      } catch {
        // ignore -- private browsing / blocked storage
      }
      return next;
    });
  }

  const home = homeFor(role);

  return (
    <>
      <MobileNav role={role} />
      <aside className="print:hidden hidden md:flex md:w-64 md:shrink-0 md:sticky md:top-0 md:h-screen flex-col bg-green-900 text-white">
        <Link href={home} className="flex items-center gap-3 px-5 py-5 border-b border-white/10">
          <Image src="/logo.png" alt="" width={40} height={40} className="rounded-full bg-green-50" priority />
          <span className="leading-tight">
            <span className="block text-base font-bold">Charlie Dairy</span>
            <span className="block text-[11px] font-medium uppercase tracking-wider text-green-300">Farm management</span>
          </span>
        </Link>
        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 text-sm [scrollbar-width:thin] [scrollbar-color:rgba(255,255,255,0.25)_transparent]">
          <div className="mb-2 flex flex-col gap-0.5 border-b border-white/15 pb-2">
            {top.map((item) => {
              const active = current?.item.label === item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${active ? "bg-white/15 text-white" : "text-green-50 hover:bg-white/10 hover:text-white"}`}
                >
                  {item.label}
                </Link>
              );
            })}
          </div>
          {sections.map((s) => {
            const isOpen = hydrated ? !collapsed.has(s.key) : s.key === activeSectionKey || s.key === "today";
            const isActiveSection = s.key === activeSectionKey;
            return (
              <div key={s.key} className="mt-1">
                <button
                  type="button"
                  onClick={() => toggle(s.key)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-semibold transition-colors hover:bg-white/10 ${isActiveSection ? "text-white" : "text-green-200"}`}
                  aria-expanded={isOpen}
                >
                  {SECTION_ICON[s.key]}
                  <span className="flex-1">{s.label}</span>
                  <Chevron open={isOpen} />
                </button>
                {isOpen && (
                  <div className="ml-[22px] mt-0.5 flex flex-col border-l border-white/15 pl-2">
                    {s.items.map((item, i) => {
                      const active = current?.item.label === item.label;
                      return (
                        <div key={item.href} className="flex flex-col">
                          {item.group && item.group !== s.items[i - 1]?.group && (
                            <span className="px-3 pb-0.5 pt-2 text-[10px] font-semibold uppercase tracking-wider text-green-300/80">{item.group}</span>
                          )}
                          <Link
                            href={item.href}
                            aria-current={active ? "page" : undefined}
                            className={`rounded-md px-3 py-1.5 text-[13px] transition-colors ${active ? "bg-white/15 font-semibold text-white" : "text-green-100/90 hover:bg-white/10 hover:text-white"}`}
                          >
                            {item.label}
                          </Link>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>
      </aside>
    </>
  );
}
