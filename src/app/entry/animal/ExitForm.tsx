"use client";

import EventDate from "@/components/EventDate";
import { useKeptForm } from "@/components/useKeptForm";
import { recordExit, type FormState } from "./actions";

export default function ExitForm({ cowId, tag }: { cowId: string; tag: string }) {
  const [state, onSubmit, isPending] = useKeptForm<FormState>(recordExit, undefined);

  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4 bg-white border border-neutral-200 rounded-lg p-4">
      <input type="hidden" name="cowId" value={cowId} />
      <fieldset className="flex flex-wrap gap-4">
        <legend className="text-sm font-medium text-neutral-700 mb-1">What happened</legend>
        <label className="flex items-center gap-2 text-base">
          <input type="radio" name="outcome" value="SOLD" required /> Sold
        </label>
        <label className="flex items-center gap-2 text-base">
          <input type="radio" name="outcome" value="DEAD" required /> Died
        </label>
      </fieldset>
      <EventDate />
      <div className="flex flex-col gap-1">
        <label htmlFor="notes" className="text-sm font-medium text-neutral-700">
          Notes (buyer, price, cause)
        </label>
        <input id="notes" name="notes" maxLength={500} className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
      </div>
      <label className="flex items-start gap-2 text-sm text-neutral-700">
        <input type="checkbox" name="confirm" required className="mt-1" />
        Yes, take tag {tag} off the farm. It leaves the daily lists and reminders.
      </label>
      <p className="text-xs text-neutral-500">If money was received, also press Cash In in the Cash Book and choose Animal or calf sold.</p>
      {state && (
        <p className={`text-sm ${state.success ? "text-green-700" : "text-red-600"}`} role="status">
          {state.message}
        </p>
      )}
      <button type="submit" disabled={isPending} className="bg-green-700 text-white rounded-md py-2 font-medium disabled:opacity-60">
        {isPending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
