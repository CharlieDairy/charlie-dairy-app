"use client";

import { useRef, useEffect, useState } from "react";
import { submitCash, type FormState } from "./actions";
import { useKeptForm } from "@/components/useKeptForm";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default function CashForm({
  categories,
  vendorNames,
  customerNames = [],
  direction,
}: {
  categories: string[];
  vendorNames: string[];
  /** Active customers: a milk-sale receipt must say whose money it is. */
  customerNames?: string[];
  direction?: "IN" | "OUT";
}) {
  const [category, setCategory] = useState("");
  const [dir, setDir] = useState<"IN" | "OUT">(direction ?? "IN");
  const isMilkReceipt = dir === "IN" && category.trim().toLowerCase() === "cash sale proceed for milk";
  const [state, formAction, isPending] = useKeptForm<FormState>(submitCash, undefined);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state?.success) {
      formRef.current?.reset();
    }
  }, [state]);

  return (
    <form ref={formRef} method="post" onSubmit={formAction} onReset={() => setCategory("")} className="flex flex-col gap-4 bg-white border border-neutral-200 rounded-lg p-4">
      <div className="flex flex-col gap-1">
        <label htmlFor="date" className="text-sm font-medium text-neutral-700">Date</label>
        <input id="date" name="date" type="date" required defaultValue={todayIso()} className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
      </div>
      {direction ? (
        <input type="hidden" name="direction" value={direction} />
      ) : (
        <div className="flex flex-col gap-1">
          <span className="text-sm font-medium text-neutral-700">Direction</span>
          <div className="flex gap-4">
            <label className="flex items-center gap-2">
              <input type="radio" name="direction" value="IN" defaultChecked onChange={() => setDir("IN")} /> Cash In
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" name="direction" value="OUT" onChange={() => setDir("OUT")} /> Cash Out
            </label>
          </div>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="amount" className="text-sm font-medium text-neutral-700">Amount (Rs)</label>
        <input id="amount" name="amount" type="number" step="1" min="0" required className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
      </div>
      <div className="flex flex-col gap-1">
        <span className="text-sm font-medium text-neutral-700">Mode</span>
        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="CASH" defaultChecked /> Cash
          </label>
          <label className="flex items-center gap-2">
            <input type="radio" name="mode" value="BANK" /> Bank
          </label>
        </div>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="category" className="text-sm font-medium text-neutral-700">Category</label>
        <input id="category" name="category" list="category-options" required value={category} onChange={(e) => setCategory(e.target.value)} className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
        <datalist id="category-options">
          {categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
      </div>
      {isMilkReceipt && (
        <div className="flex flex-col gap-1 rounded-md border border-green-200 bg-green-50 p-3">
          <label htmlFor="customer" className="text-sm font-medium text-neutral-700">Which customer is this from?</label>
          <select id="customer" name="customer" required defaultValue="" className="border border-neutral-300 rounded-md px-3 py-2 text-base bg-white">
            <option value="">Select a customer…</option>
            {customerNames.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <p className="text-xs text-neutral-500">The receipt is recorded as that customer&apos;s payment, so their balance goes down. If one receipt covers several customers, enter one entry per customer.</p>
        </div>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="party" className="text-sm font-medium text-neutral-700">Party (optional)</label>
        <input id="party" name="party" type="text" list="party-options" placeholder="e.g. a vendor name, for Vendor Ledger" className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
        <datalist id="party-options">
          {vendorNames.map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="remark" className="text-sm font-medium text-neutral-700">Remark</label>
        <input id="remark" name="remark" type="text" className="border border-neutral-300 rounded-md px-3 py-2 text-base" />
      </div>
      {state && (
        <p className={`text-sm ${state.success ? "text-green-700" : "text-red-600"}`} role="status">
          {state.message}
        </p>
      )}
      <button
        type="submit"
        disabled={isPending}
        className={`text-white rounded-md py-2 font-medium disabled:opacity-60 ${direction === "OUT" ? "bg-red-600 hover:bg-red-700" : "bg-green-700 hover:bg-green-800"}`}
      >
        {isPending ? "Saving…" : direction === "OUT" ? "Save Cash Out" : direction === "IN" ? "Save Cash In" : "Save Entry"}
      </button>
    </form>
  );
}
