"use client";

import DateInput from "@/components/DateInput";
import Link from "next/link";
import { useState } from "react";
import { formatRs, formatDate } from "@/lib/format";
import DeleteRowButton from "@/components/DeleteRowButton";
import { updateMilkSale, deleteMilkSale, type FormState } from "./actions";
type CustomerOption = { id: string; name: string; agreedRate: number | null };
import { useKeptForm } from "@/components/useKeptForm";

export type LedgerSaleRow = {
  id: string;
  date: string; // ISO date, yyyy-mm-dd
  buyer: string;
  customerId: string | null;
  shift: "MORNING" | "AFTERNOON" | "EVENING" | null;
  litres: number;
  rate: number | null;
  amount: number;
};

function DeleteButton({ id, needsApproval }: { id: string; needsApproval: boolean }) {
  return (
    <DeleteRowButton
      action={deleteMilkSale}
      hiddenFields={{ id }}
      confirmMessage={needsApproval ? "Ask the Admin to delete this sale entry? Nothing is removed until the Admin approves it." : "Delete this sale entry? This can't be undone."}
      icon={<span className="text-xs px-1">{needsApproval ? "Request delete" : "Delete"}</span>}
    />
  );
}

function EditRow({
  sale,
  customers,
  onCancel,
  colSpan,
}: {
  sale: LedgerSaleRow;
  customers: CustomerOption[];
  onCancel: () => void;
  colSpan: number;
}) {
  const [state, formAction, isPending] = useKeptForm<FormState>(updateMilkSale, undefined);

  if (state?.success) onCancel();

  return (
    <tr className="border-t border-neutral-100 bg-amber-50/40">
      <td colSpan={colSpan} className="px-3 py-2">
        <form method="post" onSubmit={formAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={sale.id} />
          {/* this ledger has no shift editor, so a shift set elsewhere is carried through unchanged */}
          <input type="hidden" name="shift" value={sale.shift ?? ""} />
          <div className="flex flex-col gap-1">
            <label className="text-xs text-neutral-500">Date</label>
            <DateInput name="date" defaultValue={sale.date} required className="border border-neutral-300 rounded px-2 py-1 text-sm" />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-neutral-500">Customer</label>
            <select name="buyer" defaultValue={sale.buyer} required className="border border-neutral-300 rounded px-2 py-1 text-sm">
              {customers.map((c) => (
                <option key={c.id} value={c.name}>{c.name}</option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-neutral-500">Litres</label>
            <input name="litres" type="number" step="0.01" min="0" defaultValue={sale.litres} required className="border border-neutral-300 rounded px-2 py-1 text-sm w-24" />
          </div>
          <span className="text-xs text-neutral-400 pb-1.5">Rate and amount are recomputed from the customer&apos;s current agreed rate on save.</span>
          <button type="submit" disabled={isPending} className="bg-green-700 text-white rounded px-3 py-1.5 text-xs font-medium disabled:opacity-60">
            {isPending ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onCancel} className="text-xs rounded px-3 py-1.5 border border-neutral-300 hover:bg-neutral-100">
            Cancel
          </button>
          {state && !state.success && <span className="text-xs text-red-600 w-full">{state.message}</span>}
        </form>
      </td>
    </tr>
  );
}

export default function MilkSalesLedger({
  sales,
  customers = [],
  isAdmin = false,
  deleteNeedsApproval = false,
}: {
  sales: LedgerSaleRow[];
  customers?: CustomerOption[];
  /** shows the Edit / Delete buttons (the Admin and the farm manager) */
  isAdmin?: boolean;
  /** the farm manager's delete is a request the Admin has to approve */
  deleteNeedsApproval?: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const colCount = 6;

  return (
    <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
      <table className="min-w-full text-sm">
        <thead className="bg-neutral-100">
          <tr>
            <th className="text-left px-3 py-2">Date</th>
            <th className="text-left px-3 py-2">Customer</th>
            <th className="text-right px-3 py-2">Litres</th>
            <th className="text-right px-3 py-2">Rate</th>
            <th className="text-right px-3 py-2">Amount</th>
            {isAdmin && <th className="text-left px-3 py-2">Actions</th>}
          </tr>
        </thead>
        <tbody>
          {sales.map((s) =>
            editingId === s.id ? (
              <EditRow key={s.id} sale={s} customers={customers} onCancel={() => setEditingId(null)} colSpan={colCount} />
            ) : (
              <tr key={s.id} className="border-t border-neutral-100">
                <td className="px-3 py-2">{formatDate(s.date)}</td>
                <td className="px-3 py-2 font-medium">
                  {s.customerId ? (
                    <Link href={`/admin/customers/${s.customerId}`} className="text-primary hover:underline">
                      {s.buyer}
                    </Link>
                  ) : (
                    s.buyer
                  )}
                </td>
                <td className="px-3 py-2 text-right">{s.litres.toFixed(1)}</td>
                <td className="px-3 py-2 text-right">{s.rate !== null ? `Rs ${s.rate.toFixed(2)}` : "—"}</td>
                <td className="px-3 py-2 text-right">{formatRs(s.amount)}</td>
                {isAdmin && (
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button onClick={() => setEditingId(s.id)} className="text-xs rounded px-2 py-1 border border-neutral-300 text-neutral-700 hover:bg-neutral-100">
                        Edit
                      </button>
                      <DeleteButton id={s.id} needsApproval={deleteNeedsApproval} />
                    </div>
                  </td>
                )}
              </tr>
            )
          )}
          {sales.length === 0 && (
            <tr>
              <td colSpan={isAdmin ? colCount : colCount - 1} className="px-3 py-6 text-center text-neutral-400">No sales recorded in this period.</td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
