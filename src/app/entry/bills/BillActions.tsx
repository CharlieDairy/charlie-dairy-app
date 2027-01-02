"use client";

import DateInput from "@/components/DateInput";
import { useState } from "react";
import { useKeptForm } from "@/components/useKeptForm";
import { deleteBill, updateBill, type FormState } from "./actions";

const BOX = "border border-neutral-300 rounded-md px-3 py-2 text-base w-full";

export default function BillActions({ bill }: { bill: { id: string; supplier: string; date: string; amount: number; description: string | null } }) {
  const [editing, setEditing] = useState(false);
  const [saved, saveAction, saving] = useKeptForm<FormState>(updateBill, undefined);
  const [removed, removeAction, removing] = useKeptForm<FormState>(deleteBill, undefined);
  const message = removed ?? saved;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => setEditing((v) => !v)} className="rounded-md border border-neutral-300 px-3 py-1.5 text-sm font-medium text-neutral-700 hover:bg-neutral-100">
          {editing ? "Close" : "Edit"}
        </button>
        <form
          method="post"
          onSubmit={(e) => {
            if (!window.confirm(`Delete the bill from ${bill.supplier}?`)) return e.preventDefault();
            removeAction(e);
          }}
        >
          <input type="hidden" name="id" value={bill.id} />
          <button type="submit" disabled={removing} className="rounded-md border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60">
            Delete
          </button>
        </form>
      </div>

      {editing && (
        // onReset is stopped so the boxes keep showing what was saved, not what the page loaded with
        <form method="post" onSubmit={saveAction} onReset={(e) => e.preventDefault()} className="grid gap-2 sm:grid-cols-2">
          <input type="hidden" name="id" value={bill.id} />
          <input name="supplier" aria-label="Supplier" required defaultValue={bill.supplier} className={BOX} />
          <DateInput name="date" aria-label="Date" required defaultValue={bill.date} className={BOX} />
          <input name="amount" aria-label="Amount" type="number" step="0.01" min="0" required defaultValue={bill.amount} className={BOX} />
          <input name="description" aria-label="Description" defaultValue={bill.description ?? ""} placeholder="What it was for" className={BOX} />
          <button type="submit" disabled={saving} className="rounded-md bg-green-700 py-2 font-medium text-white disabled:opacity-60 sm:col-span-2">
            {saving ? "Saving…" : "Save changes"}
          </button>
        </form>
      )}

      {message && <p className={`text-sm ${message.success ? "text-green-700" : "text-red-600"}`} role="status">{message.message}</p>}
    </div>
  );
}
