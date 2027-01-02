"use client";

import DateInput from "@/components/DateInput";
import Link from "next/link";
import { useState, useEffect, type ReactNode } from "react";
import { useActionState } from "react";
import { formatRs, formatDate } from "@/lib/format";
import DeleteRowButton from "@/components/DeleteRowButton";
import { updateCapitalEntry, deleteCapitalEntry, deleteCapitalEntries, type FormState, type BulkDeleteState } from "./actions";
import { useKeptForm } from "@/components/useKeptForm";

export type LedgerEntry = {
  id: string;
  date: string; // YYYY-MM-DD
  partner: string;
  description: string;
  venture: string | null;
  credit: number;
  debit: number;
  balance: number;
  /** A Cash Book entry is changed in the Cash Book, not here. */
  cashEntryNo: number | null;
};

function Ic({ children }: { children: ReactNode }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {children}
    </svg>
  );
}
const IconEdit = <Ic><path d="M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7" /><path d="M18.5 2.5a2.12 2.12 0 013 3L12 15l-4 1 1-4z" /></Ic>;
const IconTrash = <Ic><polyline points="3 6 5 6 21 6" /><path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M9 6V4a1 1 0 011-1h4a1 1 0 011 1v2" /></Ic>;

function EditRow({ entry, colSpan, onDone }: { entry: LedgerEntry; colSpan: number; onDone: () => void }) {
  const [state, formAction, isPending] = useKeptForm<FormState>(updateCapitalEntry, undefined);
  const direction = entry.credit > 0 ? "CONTRIBUTION" : "WITHDRAWAL";
  const amount = entry.credit > 0 ? entry.credit : entry.debit;

  useEffect(() => {
    if (state?.success) onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  return (
    <tr className="border-t border-neutral-100 bg-amber-50/50">
      <td colSpan={colSpan} className="px-3 py-2">
        <form method="post" onSubmit={formAction} className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="id" value={entry.id} />
          <div className="flex flex-col gap-0.5">
            <label className="text-xs text-neutral-500">Date</label>
            <DateInput name="date" defaultValue={entry.date} required className="border border-neutral-300 rounded px-2 py-1 text-sm" />
          </div>
          <div className="flex flex-col gap-0.5">
            <label className="text-xs text-neutral-500">Partner</label>
            <input name="partner" list="capital-edit-partners" defaultValue={entry.partner} required className="border border-neutral-300 rounded px-2 py-1 text-sm" />
          </div>
          <div className="flex flex-col gap-0.5 flex-1 min-w-[140px]">
            <label className="text-xs text-neutral-500">Comments</label>
            <input name="description" defaultValue={entry.description} required className="border border-neutral-300 rounded px-2 py-1 text-sm w-full" />
          </div>
          <div className="flex flex-col gap-0.5">
            <label className="text-xs text-neutral-500">Investment</label>
            <input name="venture" list="capital-edit-ventures" defaultValue={entry.venture ?? ""} className="border border-neutral-300 rounded px-2 py-1 text-sm" />
          </div>
          <div className="flex flex-col gap-0.5">
            <label className="text-xs text-neutral-500">Direction</label>
            <select name="direction" defaultValue={direction} className="border border-neutral-300 rounded px-2 py-1 text-sm">
              <option value="CONTRIBUTION">In</option>
              <option value="WITHDRAWAL">Out</option>
            </select>
          </div>
          <div className="flex flex-col gap-0.5">
            <label className="text-xs text-neutral-500">Amount</label>
            <input name="amount" type="number" step="1" min="0" defaultValue={amount} required className="border border-neutral-300 rounded px-2 py-1 text-sm w-28" />
          </div>
          <button type="submit" disabled={isPending} className="bg-green-700 text-white rounded px-3 py-1.5 text-xs font-medium disabled:opacity-60">
            {isPending ? "Saving…" : "Save"}
          </button>
          <button type="button" onClick={onDone} className="text-xs text-neutral-500 px-2">
            Cancel
          </button>
          {state && !state.success && <p className="text-xs text-red-600 w-full">{state.message}</p>}
        </form>
      </td>
    </tr>
  );
}

export default function CapitalLedgerTable({
  entries,
  partners,
  ventures,
  isAdmin = false,
}: {
  entries: LedgerEntry[];
  partners: string[];
  ventures: string[];
  isAdmin?: boolean;
}) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkState, bulkAction, isBulkPending] = useActionState<BulkDeleteState, FormData>(deleteCapitalEntries, undefined);

  useEffect(() => {
    if (bulkState?.success) setSelected(new Set());
  }, [bulkState]);

  const toggleSelect = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const own = entries.filter((e) => e.cashEntryNo === null);
  const allSelected = own.length > 0 && own.every((e) => selected.has(e.id));
  const colSpan = isAdmin ? 10 : 9;

  return (
    <div className="flex flex-col gap-3">
      {isAdmin && (
        <form
          action={bulkAction}
          onSubmit={(e) => {
            if (!confirm(`Delete ${selected.size} selected entr${selected.size === 1 ? "y" : "ies"}? This can't be undone.`)) e.preventDefault();
          }}
          className="flex items-center gap-3 flex-wrap"
        >
          {Array.from(selected).map((id) => (
            <input key={id} type="hidden" name="entryIds" value={id} />
          ))}
          <label className="flex items-center gap-1.5 text-xs text-neutral-600">
            <input
              type="checkbox"
              checked={allSelected}
              onChange={() => {
                setSelected((prev) => {
                  const next = new Set(prev);
                  for (const e of own) {
                    if (allSelected) next.delete(e.id); else next.add(e.id);
                  }
                  return next;
                });
              }}
            />
            Select All ({own.length})
          </label>
          <button
            type="submit"
            disabled={selected.size === 0 || isBulkPending}
            className="text-xs rounded px-3 py-1.5 border border-red-200 text-red-700 hover:bg-red-50 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isBulkPending ? "Deleting…" : `Delete selected (${selected.size})`}
          </button>
          {bulkState && <p className={`text-xs ${bulkState.success ? "text-green-700" : "text-red-600"}`}>{bulkState.message}</p>}
        </form>
      )}

      <div className="overflow-x-auto bg-white border border-neutral-200 rounded-lg">
        <datalist id="capital-edit-partners">
          {partners.map((p) => <option key={p} value={p} />)}
        </datalist>
        <datalist id="capital-edit-ventures">
          {ventures.map((v) => <option key={v} value={v} />)}
        </datalist>
        <table className="min-w-full text-sm">
          <thead className="bg-neutral-100">
            <tr>
              {isAdmin && <th className="px-3 py-2 w-8"></th>}
              {["Date", "From/To", "Comments", "Collection", "Payments", "Balance", "Amount", "Investment", "Actions"].map((h) => (
                <th key={h} className="px-3 py-2 text-center">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {entries.map((e) =>
              editingId === e.id ? (
                <EditRow key={e.id} entry={e} colSpan={colSpan} onDone={() => setEditingId(null)} />
              ) : (
                <tr key={e.id} className="border-t border-neutral-100">
                  {isAdmin && (
                    <td className="px-3 py-2">
                      {e.cashEntryNo === null && (
                        <input type="checkbox" checked={selected.has(e.id)} onChange={() => toggleSelect(e.id)} aria-label={`Select entry for ${e.partner}`} />
                      )}
                    </td>
                  )}
                  <td className="px-3 py-2 text-center whitespace-nowrap">{formatDate(e.date)}</td>
                  <td className="px-3 py-2 text-center">{e.partner}</td>
                  <td className="px-3 py-2 text-center">{e.description}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">{e.credit ? formatRs(e.credit) : "—"}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">{e.debit ? formatRs(e.debit) : "—"}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">{formatRs(e.balance)}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap font-medium">{formatRs(e.credit - e.debit)}</td>
                  <td className="px-3 py-2 text-center whitespace-nowrap">{e.venture ?? "—"}</td>
                  <td className="px-3 py-2">
                    {e.cashEntryNo !== null ? (
                      <Link href="/admin/reports/cash-register?mode=ALL" className="text-green-700 underline whitespace-nowrap">
                        Cash Book #{e.cashEntryNo}
                      </Link>
                    ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(e.id)}
                        title="Edit"
                        className="p-1.5 rounded border border-neutral-200 text-neutral-500 hover:bg-neutral-100"
                      >
                        {IconEdit}
                      </button>
                      {isAdmin && (
                        <DeleteRowButton
                          action={deleteCapitalEntry}
                          hiddenFields={{ id: e.id }}
                          confirmMessage={`Delete this capital entry (${e.partner} — ${e.description})? This can't be undone.`}
                          icon={IconTrash}
                        />
                      )}
                    </div>
                    )}
                  </td>
                </tr>
              )
            )}
            {entries.length === 0 && (
              <tr>
                <td colSpan={colSpan} className="px-3 py-6 text-center text-neutral-400">No entries for this filter.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
