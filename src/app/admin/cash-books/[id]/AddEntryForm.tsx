"use client";

import { useKeptForm } from "@/components/useKeptForm";
import { addCashBookEntry, type FormState } from "../actions";

const box = "w-full border border-neutral-300 rounded-md px-3 py-2 text-base";

export default function AddEntryForm({ bookId, today, categories, projects }: { bookId: string; today: string; categories: string[]; projects: string[] }) {
  const [state, onSubmit, isPending] = useKeptForm<FormState>(addCashBookEntry, undefined);
  return (
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-3 rounded-lg border border-neutral-200 bg-white p-4">
      <h2 className="font-semibold text-text">Add an entry</h2>
      <input type="hidden" name="bookId" value={bookId} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-sm font-medium">
          Cash In or Out
          <select name="direction" required defaultValue="" className={box}>
            <option value="" disabled>Choose…</option>
            <option value="IN">Cash In</option>
            <option value="OUT">Cash Out</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Amount (Rs)
          <input name="amount" type="number" step="0.01" min="0.01" required className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Date
          <input name="date" type="date" required defaultValue={today} className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Mode
          <select name="mode" defaultValue="Cash" className={box}>
            <option>Cash</option>
            <option>Online</option>
          </select>
        </label>
        <label className="col-span-2 flex flex-col gap-1 text-sm font-medium">
          Remark
          <input name="remark" maxLength={2000} className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Party
          <input name="party" maxLength={100} className={box} />
        </label>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Category
          <input name="category" maxLength={100} list="book-categories" className={box} />
        </label>
        {projects.length > 0 && (
          <label className="flex flex-col gap-1 text-sm font-medium">
            Project or land
            <input name="project" maxLength={60} list="book-projects" className={box} />
          </label>
        )}
      </div>
      <datalist id="book-categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
      <datalist id="book-projects">{projects.map((p) => <option key={p} value={p} />)}</datalist>
      <div className="flex items-center gap-3">
        <button type="submit" disabled={isPending} className="rounded-md bg-green-700 px-4 py-2 font-medium text-white disabled:opacity-60">
          {isPending ? "Saving…" : "Add entry"}
        </button>
        {state && <p role="status" className={`text-sm ${state.success ? "text-green-700" : "text-red-600"}`}>{state.message}</p>}
      </div>
    </form>
  );
}
