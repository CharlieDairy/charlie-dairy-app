"use client";

import DateInput from "@/components/DateInput";
import { useRef } from "react";

// The date of an animal event. It starts empty, so the day is always chosen on purpose: a date already filled with
// "today" was getting saved unchanged for things that happened earlier.

const two = (n: number) => String(n).padStart(2, "0");

/** The calendar day on this phone or computer (not UTC: before 5 a.m. in Pakistan the UTC date is still yesterday). */
function localDay(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
}

export default function EventDate({ label = "Date", name = "date", withTime = false }: { label?: string; name?: string; withTime?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);

  const pick = (daysAgo: number) => {
    if (!ref.current) return;
    const now = new Date();
    ref.current.value = withTime ? `${localDay(daysAgo)}T${two(now.getHours())}:${two(now.getMinutes())}` : localDay(daysAgo);
    ref.current.dispatchEvent(new Event("input", { bubbles: true }));
  };

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={name} className="text-sm font-medium text-neutral-700">
        {label}
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <DateInput
          ref={ref}
          id={name}
          name={name}
          withTime={withTime}
          required
          wrapperClassName="w-full sm:w-auto sm:flex-1"
          className="border border-neutral-300 rounded-md px-3 py-2 text-base"
        />
        {["Today", "Yesterday"].map((word, daysAgo) => (
          <button
            key={word}
            type="button"
            onClick={() => pick(daysAgo)}
            className="flex-1 sm:flex-none rounded-md border border-neutral-300 px-3 py-2 text-sm font-medium text-neutral-700 hover:bg-neutral-100"
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  );
}
