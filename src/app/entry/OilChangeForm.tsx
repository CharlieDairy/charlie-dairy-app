"use client";

import DateInput from "@/components/DateInput";
import { useKeptForm } from "@/components/useKeptForm";
import { recordOilChange, type FormState } from "./reminderActions";

export default function OilChangeForm({ today }: { today: string }) {
  const [state, onSubmit, isPending] = useKeptForm<FormState>(recordOilChange, undefined);
  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-sm text-neutral-700">
        Date the oil was changed
        <DateInput name="date" required max={today} className="rounded-md border border-neutral-300 bg-white px-3 py-2" />
      </label>
      <button type="submit" disabled={isPending} className="rounded-md bg-green-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
        {isPending ? "Saving..." : "Save"}
      </button>
      {state && <p role="status" className={`w-full text-sm ${state.success ? "text-green-700" : "text-red-700"}`}>{state.message}</p>}
    </form>
  );
}
