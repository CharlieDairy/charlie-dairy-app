"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";

type Option = { value: string; label: string };

const href = (month: string) => `/entry/bills?month=${month}`;

/** Chooses the month Bills to Pay shows: the list, or one step back or forward. */
export default function MonthPicker({ options, selected }: { options: Option[]; selected: string }) {
  const router = useRouter();
  const months = options.filter((o) => o.value !== "all");
  const at = months.findIndex((o) => o.value === selected);
  const before = at > 0 ? months[at - 1].value : null;
  const after = at >= 0 && at < months.length - 1 ? months[at + 1].value : null;

  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {before && <Link href={href(before)} scroll={false} className="link-btn" aria-label="Previous month">‹ Previous</Link>}
      <label htmlFor="month" className="sr-only">Month</label>
      <select
        id="month"
        value={selected}
        onChange={(e) => router.push(href(e.target.value), { scroll: false })}
        className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-base font-semibold"
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      {after && <Link href={href(after)} scroll={false} className="link-btn" aria-label="Next month">Next ›</Link>}
    </div>
  );
}
