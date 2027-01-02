"use client";

import { datesAsDMY } from "@/lib/format";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function ReminderStripBar({ overdue, today, first }: { overdue: number; today: number; first: string }) {
  // the Today page already lists everything
  if (usePathname() === "/entry") return null;
  const counts = [overdue && `${overdue} overdue`, today && `${today} to do today`].filter(Boolean).join(", ");
  return (
    <Link
      href="/entry"
      className={`print:hidden flex items-center gap-2 border-b px-4 py-2 text-sm md:px-8 ${overdue ? "border-red-200 bg-red-50 text-red-900" : "border-amber-200 bg-amber-50 text-amber-900"}`}
    >
      <span className="shrink-0 font-semibold">{counts}</span>
      <span className="min-w-0 flex-1 truncate">{datesAsDMY(first)}</span>
      <span className="shrink-0 font-semibold underline">See all</span>
    </Link>
  );
}
