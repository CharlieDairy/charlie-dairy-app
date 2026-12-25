"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { isWithin } from "@/lib/nav";

export type ReportGroup = { label: string; tabs: { href: string; label: string }[] };

// The period chosen on one finance report stays chosen on the next. (The other reports share theirs through the period
// bar's own cookie, see lib/period.ts.)
const KEPT = ["year", "month", "range"];

export default function ReportTabs({ groups }: { groups: ReportGroup[] }) {
  const pathname = usePathname();
  const search = useSearchParams();
  const group = groups.find((g) => g.tabs.some((t) => isWithin(pathname, t.href)));
  if (!group || group.tabs.length < 2) return null;

  const kept = new URLSearchParams();
  for (const key of KEPT) {
    const value = search.get(key);
    if (value) kept.set(key, value);
  }
  const query = kept.size ? `?${kept}` : "";

  return (
    <nav aria-label={group.label} className="mb-4 flex flex-wrap gap-1.5 border-b border-border pb-3 print:hidden">
      {group.tabs.map((t) => {
        const active = isWithin(pathname, t.href);
        return (
          <Link
            key={t.href}
            href={`${t.href}${query}`}
            aria-current={active ? "page" : undefined}
            className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-primary text-white" : "bg-white text-text-muted border border-border hover:bg-primary-light"}`}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
